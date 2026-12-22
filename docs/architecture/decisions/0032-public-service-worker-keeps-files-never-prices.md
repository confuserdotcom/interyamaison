# 0032. A service worker for the public site keeps code and photos, never a page or a price

- Status: Accepted. The worker shipped 2026-12-22 (CON-381), switched off in production until CON-377's field baseline is done (see "Amendment" below)
- Date: 2026-12-21
- Decided by: the owner (approved 2026-12-20, "correct prices come before speed"), on the plan "premium, fast, real" (Speed floor)
- Linear: CON-381

## Context

A returning visitor on a phone downloads the site's code and photos again whenever the browser's own cache has dropped them. Phones evict often, and `public/photos`, `public/catalog` and `public/brand` carry no hash in their names, so they get only a day of cache (`next.config.ts`). A service worker can keep these files on the phone, so a repeat visit draws photos and code at once (about 0.1 to 0.3 s instead of the network).

The danger is the one rule that outranks speed (AGENTS.md, "When goals conflict"): **a price must never come from a copy**. A worker that keeps a page, or React's page data, could show last week's price after the atelier changed it.

What already holds on main:
- `placeOrder` re-prices every line with `priceFor` and never trusts a browser price, so a stale price can never be *charged*. It could still be *shown*, which is what this ADR guards against.
- Admin price, product and promotion changes call `refresh.tag("shop")`.
- Product photos uploaded in the admin are stored once under a content hash (`products/<slug>/photo-<12 hex>.<ext>`, `hashedName`, cache one year). A new photo is a new name.
- Private files (receipts, work photos, request files, client photos) are other buckets, read through signed URLs.
- `public/admin-sw.js` already exists. It is registered with scope `/admin/` for phone alerts only and caches nothing.

## Options

1. **No worker.** Rely on the browser cache. Simple, but phones evict, and unhashed photos are re-checked daily.
2. **A library (Workbox, Serwist).** Full-featured, but 20+ KB, a build plugin, and rules written as config that is easy to widen by accident.
3. **Our own small worker with an allowlist.** About 60 lines. It answers only for files that can never hold a price, and lets everything else go to the network untouched.

## Decision

Option 3.

**What it keeps (an allowlist; anything not listed passes through untouched):**

| Request | Strategy | Why it's safe |
| --- | --- | --- |
| `GET /_next/static/*` (code, CSS, fonts from `next/font`) | cache first | the name carries a build hash, so the bytes never change |
| `GET /_next/image?url=…/storage/v1/object/public/products/…/photo-<12 hex>.<ext>` | cache first | the name is the photo's content hash |
| `GET /_next/image?url=/photos/…`, `/catalog/…`, `/brand/…` (the shipped photos) | the copy at once, refreshed in the background | no price in a photo; at worst an old photo shows for one visit |

**What it never touches:** a page (`request.mode === "navigate"`), React page data (an `RSC` header or `_rsc` param), any request that isn't a `GET` (server actions are `POST`), `/api/*`, `/admin/*`, `/commande`, `/payer/*`, `/suivi/*`, any other origin (Supabase signed URLs, the originals of CON-395's fallback), and any other bucket. It has no offline page.

**Scope and the admin.** The worker is registered with scope `/` from the public layout only (`app/[lang]/layout.tsx`), never from the admin. On a phone that also has the admin's alerts, `/admin/` stays with `admin-sw.js`, which is the narrower scope and so wins. Elsewhere the public worker may see admin requests, but its allowlist bypasses them. The only admin files it could keep are `/_next/static` code, which is public and contains no data. Signing out of the admin therefore leaves nothing of the admin's data in the worker's caches.

**Updates.** The worker is served by a route, `/sw.js`, that writes the deployment's commit (`VERCEL_GIT_COMMIT_SHA`) into the script, with `Cache-Control: no-cache` and `updateViaCache: "none"` (Next's PWA guide). So every deploy is a new worker. On activation it keeps the code caches of the current and the previous deploy (an open tab from before the deploy may still need an old chunk) and deletes older ones. The photo cache is shared across deploys and capped at 150 entries, the oldest dropped first.

**Off switch.** ~~With `PUBLIC_SW_OFF=1` in Vercel and a redeploy~~ (replaced, see "Amendment"): `/sw.js` becomes a worker that deletes every cache it made and unregisters itself. The layout stops registering it, and calls `unregister()` for visitors who already have it. A visitor is clean after their next visit. No code change is needed.

## Proof required before the worker ships (CON-381 "Done when")

- The regression guard: after a price change and a revalidation, a returning visitor *with the worker* sees the new price on the product, the catalogue and the cart, at 390 and 1440. It must fail if the worker ever answers a page or page data. A second check: the admin changes a price while a client has the product page open; cart and checkout show the new price, and the order is stored at it. This guards Next's own client cache, without any worker.
- A second visit loads code and photos from the worker, with no network for them.
- After the admin signs out, the worker's caches hold no admin page, no data and no private file.
- The off switch, proven on a preview deployment.

## Consequences

- Repeat visits draw code and photos from the phone. Pages and prices always come from the network, as today.
- A new kind of file the site should keep must be added to the allowlist on purpose, with a reason. A wide rule (`/*`) is not allowed.
- One more moving part in production. The off switch is the recovery path, and `docs/runbooks/load.md` "First 10 minutes" will name it when the worker ships.
- The shipped photos in `public/` may show a day-old version for one visit after a swap. Renaming the file avoids even that.

## Amendment, 2026-12-22 (CON-381): off unless switched on

The worker ships **switched off**. CON-377 is collecting two weeks of real visitors' speed, and a worker that changes repeat visits in the middle of it would spoil that baseline.

- It runs only when `NEXT_PUBLIC_SW_ENABLED` is exactly `1` at build time (Vercel, then a redeploy). Any other value, or none, is "off". This replaces `PUBLIC_SW_OFF`: the safe state is the default, and a typo means off.
- Off is the kill switch. `/sw.js` then serves the off worker (it deletes every `interya-sw-*` cache and unregisters itself), and the public layout (`components/PublicWorker.tsx`) unregisters a `/sw.js` registration and deletes those caches on the next page. `admin-sw.js` is never touched.
- The worker registers only in a production build, after the page's `load` event, so it never competes with the first photo.
- Turning it on is CON-419: after CON-377's baseline, set `NEXT_PUBLIC_SW_ENABLED=1` in Vercel production and redeploy, with the off switch proven on a preview first.

Built as decided above, with these details:
- The allowlist lives in one function, `swKind` in `lib/sw/worker.ts`, which the script embeds, and its unit test runs the script itself. `/_next/static/*` is kept only with no query, or Vercel's `?dpl=`. Product photos are kept only under a hashed name (`<shot>-<12 hex>.jpg|png|webp` in the public `products` bucket, any `*.supabase.co` project); the older unhashed names can be overwritten in place, so they pass through.
- Shipped photos (`/photos`, `/catalog`, `/brand`) are answered from the copy at once, and fetched again in the background only once that copy is a day old, instead of on every view. A second visit soon after the first then uses no network for them.
- Code caches keep at most 400 files and the photo cache 150; the oldest go first. Only a `200` answer from the site itself is kept (never a 402 from the optimizer, never `no-store`). A `Range` request passes through.
- The version is the commit plus the build time, written into the script at build (`app/sw.js/route.ts`, prerendered), and `/sw.js` is served with `no-cache, no-store, must-revalidate`.

Proof (`scripts/e2e/service-worker.mjs`, by hand: it needs a build with the worker on and the local database):
- a second visit draws code and photos from the worker and no page or page data;
- after the admin raises a price, a returning visitor with the worker sees it on the product, the catalogue, the cart and the checkout, and the order is stored at it;
- after the admin signs out in that browser, the caches hold only code and photos;
- the off switch, as one visitor across a build with the worker on and one without.

The second check from "Proof required" (the admin changes a price while the client keeps the product page open) found a real problem that has nothing to do with the worker: Next's client cache shows the old price in the cart and the checkout for up to 5 minutes, while the order is stored at the new one. It is CON-418, and the script's `router-cache` mode is its test.

# Deep review — 2026-12-15 (stage 2)

Second pass, asked for by the owner: system design, architecture, SEO,
engineering best practices, aesthetics. This file documents only findings
that are **new** relative to `2026-12-15-full-review.md` (H1, M1–M5, L1–L5,
tracked as CON-192…CON-200). Each finding below became a Linear Backlog
issue in project "Code & UI/UX review follow-ups" (team CON).

Base: `origin/main` @ `9bc2f55`.

## Things that got better since review 1 (verified, no action needed)

- The "two kinds of order" gap flagged in `docs/architecture/overview.md` is
  **already fixed in code**: `20261216000001_orders_shop_link.sql` adds
  `orders.shop_order_id` (unique, FK to `shop_orders`, on delete restrict) and
  `20261216000002_convert_shop_order.sql` adds the idempotent
  `convert_shop_order` RPC (checks line sums against the stored total, rejects
  stale version / cancelled orders, `check_can('sales.write')`, execute granted
  to `authenticated` only).
- CMI boutique callback (`app/api/cmi/boutique/route.ts`) now dedupes replays
  via the unique CMI transaction id in `integration_events` (23505 → capture,
  no double count), validates the signature, and refuses amounts that would
  overpay.
- `seoMeta` is adopted across public pages; JSON-LD exists on
  `produit/[slug]`, `BusinessLd`, `ContentPages`, `Journal`.
- `next.config.ts` sets real security headers on `/admin/**` and
  `/(payer|suivi)/**`; local woff2 fonts; `bodySizeLimit` set.

## Findings

### D1 — High — residual payment race + no reconciliation (shop orders)

`app/api/cmi/boutique/route.ts` reads the order (`select total, deposit,
paid`), then writes `paid = o.paid + amount` — a read-modify-write with no
row lock and no atomic increment. Replay of the *same* transaction is safely
deduped by the unique `integration_events` insert, but two *distinct* valid
CMI transactions arriving concurrently (double-charge scenario) both pass the
insert and both compute `paid` from the same stale value: one increment is
lost. The order then looks under-paid forever.

Fix: make the money write atomic in Postgres — an RPC (`security definer`,
service-role only) that does `select … for update` on the order row, applies
the overpay guard, inserts the event and updates `paid` in one transaction.
Then add a daily cron that reconciles `shop_orders.paid` against the sum of
`integration_events` for the service `cmi` and alerts on drift.

Done looks like: concurrent double-callback test proves `paid` equals the sum
of recorded transactions; cron reconciliation exists.

### D2 — Medium — docs drift: architecture overview is stale

`docs/architecture/overview.md` says "32 migrations in
`supabase/migrations/`"; there are **52**. It also still presents the
"two kinds of order" as an open gap / ADR 0002 proposal, while the fix
shipped on 2026-12-16. Anyone onboarding from the overview gets a wrong
picture of the data model.

Fix: update the overview (migration count, orders↔shop_orders bridge, ADR
0002 status), and check `docs/STATUS.md` "Next, in order" against reality.
Consider a `npm run check` guard that fails when the documented migration
count differs from `ls supabase/migrations | wc -l` (the repo already enforces
session-note shape with `npm run check`; this fits the same spirit).

### D3 — Medium — stray files at the repo root

Untracked: `blender/`, `docs/blender/`, `run.log`, `scratch-con130/` — and
`docs/reviews/` itself is untracked, meaning the review documents (shared
knowledge per AGENTS.md) are not committed. House rule: "leave the place
cleaner than you found it". Files the reviewer did not create need owner
consent to delete, so this is a request, not an action.

Done looks like: owner decides per item — commit or delete `blender/`,
`docs/blender/`, `scratch-con130/`, `run.log`; `docs/reviews/*.md` committed
to git.

### D4 — Medium — rate limiting is in-process only, and absent on AI endpoints under load

`app/api/assistant/route.ts` (40/min) and `app/api/vision/route.ts` (15/min)
use the in-memory limiter in `lib/ai/http.ts`. On serverless each instance has
its own counter, so the limit is per-warm-instance, not per-client: a burst
rotating across instances (or just cold starts) bypasses it, while these
endpoints spend real money on AI providers. `/api/cmi/boutique` and
`/api/whatsapp` are protected by signatures (fine), `/api/cron` by its secret
(fine) — the AI endpoints are the exposure.

Fix: move the counter to shared storage — Vercel Firewall rate rules (zero
code) or Upstash Ratelimit keyed on client IP + order id. Also cap the
`/configurateur` 3D asset downloads with the existing static cache headers.

### D5 — Low — structured-data coverage has holes (SEO)

JSON-LD ships on `produit/[slug]`, `BusinessLd`, `ContentPages`, `Journal`,
but **not** on `pieces/[room]` or `catalogue/[cat]` (verified by grep: only
those 4 files emit `application/ld+json`). No `BreadcrumbList` anywhere.
Google rich results for rooms/collections and breadcrumb trails in search are
left on the table, and the product pages have no breadcrumb schema to match.

Fix: add `BreadcrumbList` to produit + pieces + catalogue pages, and an
`ItemList` on collection indexes. Keep it behind the existing `seoMeta` helper
pattern so fr/en stay symmetric.

### D6 — Low — public pages get no baseline security headers

`next.config.ts` sets `X-Robots-Tag`, `Referrer-Policy`, `X-Content-Type-
Options`, `X-Frame-Options`, CSP `frame-ancestors`, Permissions-Policy only
on `/admin/**` and `/(payer|suivi)/**`. The public site ships none of them.
Most are free wins and also good hygiene for the admin iframe story.

Fix: add a global baseline (`Referrer-Policy: strict-origin-when-cross-origin`,
`X-Content-Type-Options: nosniff`, `Permissions-Policy: camera=(),
geolocation=(), microphone=()`) and keep the stricter set for admin paths.

## Not filed (checked, judged OK)

- `convert_shop_order` RPC design: idempotent, sum-checked, permissioned —
  good. Just confirm the admin UI actually calls it (tracked implicitly by D2).
- `/api/cmi/retour` validates `t` as 64-hex before redirect and never trusts
  the return for money — good.
- WhatsApp webhook verifies signatures and answers fast, handles after — good.
- SEO helper adoption on public pages — good (gap is only D5).
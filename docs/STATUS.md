# Status

The live handover. Every session updates this file before it ends. Newest notes go at the top of "Session log".

Last updated: 2026-12-10

Merges to `main`: the owner gave a standing yes (2026-12-06). Merge once CI is green and the PR's own "before merge" steps are done. Remote databases, secret keys and production data still need a yes each time.

## In flight

| What | Branch / PR | Linear | State |
|---|---|---|---|
| Testing audit and strategy | `alaerattale001/con-98-testing-audit-and-strategy-what-each` | CON-98 | PR open, merge on green CI. Adds money property tests, a gate test for every server action and admin route, a DB test, `docs/quality/TESTING_AUDIT.md` and `TESTING_STRATEGY.md`. Bugs found and pinned with `it.fails`: CON-99 (checkout stores unpriced variant, finish, zone, detail), CON-101 (staff and artisans read purchase prices). Filed: CON-100 (no rate limit on checkout and leads), CON-102 (nightly e2e), CON-103 (baselines). |
| Admin v2: five roles and permission matrix | `feat/admin-v2` (worktree `../site-admin-v2`) | CON-34 | **Frozen** until the owner releases it. Its worktree has uncommitted changes: do not touch. |
| Admin redesign, one area per PR | CON-42 part 2 (one Orders list, atelier + web, with a stage filter): PR from `alaerattale001/con-42-part-2-one-orders-list`, merge on green CI. Then CON-43 | CON-42, CON-43 | Merged: #118 (CON-39), #120 (CON-40), #125 (CON-46), #135 (CON-41 Inbox), #138 (CON-66), #141 (CON-42 part 1). |
| Admin language (fr/en) per person | `alaerattale001/con-97-admin-staff-language-setting-fren` | CON-97 | PR open, merge on green CI. Migration `20261221000101_admin_prefs_lang` needs the owner's yes for live. Page bodies: CON-109 to CON-113. CON-91 (sidebar) merged as #183. |

Merged on 2026-12-03, with the owner's yes:

| What | PR, merge commit | Linear | Live database |
|---|---|---|---|
| Room sets: manifest, bucket, publish script | #121, `0744339` | CON-14 | `20261215000001_room_sets_bucket` applied |
| Room sets load from the live storage bucket | #129, `aa51d53` | CON-14 | 75 set files published |
| Design document type and address codec | #122, `42c17de` | CON-17 | none needed |
| Saved designs: `designs` table and private-token functions | #123, `dd0b285` | CON-18 | `20261215000002_designs` applied |
| Link column `orders.shop_order_id` | #124, `9f6ee51` | CON-23 | `20261216000001_orders_shop_link` applied |
| "Convert to atelier order" | #127, `37086ad` | CON-24 | `20261216000002_convert_shop_order` applied |
| Browser test of the conversion, in CI | #128, `357be28` | CON-25 | none needed |
| Studio P4 close-out | #130, `2ce8f0f` | CON-47 | 3 new `living` files published |
| "Save and share" in the studio | #132, `b2ddad6` | CON-19 | none needed (`20261215000002_designs` already applied) |

Merged on 2026-12-09: studio arrow keys on phone (CON-55), #155 as `b398df0`; the `requests.mjs` Today check retries before failing (#152, `b621989`), main green again at `eaf8a48`.

Merged on 2026-12-09, with the owner's yes: promotions engine (CON-79, ADR 0006), #147 as `8911f93`; `20261217000001_promotions` applied live by site-1d in one transaction (table, 4 policies, RLS on, `convert_shop_order` updated, 0 rows).

Merged on 2026-12-10, with the owner's yes: staff and artisans no longer read purchase prices from stock moves (CON-101), #174 as `897e88c`; `20261220000001_stock_moves_hide_cost` applied live by site-1d in one transaction (read back: `authenticated` cannot select `stock_moves.cost_c`, can select `qty`; 33 rows kept). The two `test.fails("CON-101")` pins in `tests/db/access.test.ts` live in #171 (CON-98) and become plain tests there.

Merged on 2026-12-09, with the owner's yes: removing a staff account that issued an invoice no longer fails (CON-96), #166 as `c179ba7`; `20261219000001_invoices_author_removal` applied live with `supabase db push` (dry run listed only that version; read back: recorded, new trigger rule in place). Also #165: Tarifs in the sidebar opens the Prices page (CON-78).

Merged on 2026-12-09, with the owner's yes: price editor and price history (CON-78, ADR 0008), #159 as `b3f8f26`; `20261218000001_shop_rate_sets` applied live with `supabase db push` (dry run listed only that file). Checked read-only after: RLS on, 1 select policy, `publish_shop_rates` present, 0 sets (live has no saved rates yet, so it runs on `DEFAULT_RATES`; the first publish writes the first set). Demo not changed: its dry run refused (remote-only versions, CON-54).

The live database ("Interya") now has every migration in `main`, up to `20261220000001`. That version is already recorded in the live `schema_migrations`. The demo database was not changed: its migration history has diverged from `main` (CON-54).

## Next, in order

1. Admin redesign, one area per PR (spec `specs/2026-12-03-admin-redesign.md`): CON-42 part 2 (one Orders list) in review, then CON-43 the rest.
2. CON-82: retire the separate "Commandes boutique" list once the one Orders list has a "Site" filter.
3. CON-53: take the room files out of `public/rooms/` (ADR 0003, step 4).
4. CON-54: the owner decides what the demo database is for, then it is brought in line with `main`.
5. CON-62: the studio's two-week field baselines. Counting started on 2026-12-09; run the queries in `docs/quality/METRICS.md` on 2026-12-23, after checking that `studio_perf` events with `env = 'production'` exist.

## Linear map

All work is in Linear, team `CON`. Projects:

| Project | Issues |
|---|---|
| Foundations | CON-5 to CON-14, CON-38 |
| Design persistence and configurator | CON-15 to CON-21 |
| Commerce to atelier bridge | CON-22 to CON-25 |
| 3D visual quality | CON-26 to CON-33, CON-47, CON-48 |
| Admin v2 (merged, #114) | CON-34 to CON-36 |
| Admin redesign | CON-39 onwards |
| Backlog and ideas | CON-37 |

Linear documents in project "Foundations": "Strategy summary", "How to pick up work", "Glossary".

## Blocked, or waiting for the owner

- Sentry (CON-105): code is ready and does nothing until the owner adds `NEXT_PUBLIC_SENTRY_DSN` in Vercel; `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` add readable stack traces (`docs/admin-setup.md`).

- Rewriting git history to drop the old room files: not planned (ADR 0003). Needs a yes if ever wanted.
- CON-79 promotions (live): the three "proposed" rules in ADR 0006 (rounding, estimate range, 90 % cap) still want the owner's look. Since CON-81 the whole site shows a live promotion; a start shows within 5 minutes (cache), CON-80 makes it immediate.
- CON-97 admin language (live): `20261221000101_admin_prefs_lang.sql` needs the owner's yes before it is applied (asked through site-1d). Until then picking a language on live shows "could not save" and nothing changes; the sidebar still loads (the layout reads `admin_prefs` with `*`).
- CON-80 promotions admin: `20261221000001_promotions_admin.sql` needs the owner's yes before it is applied to live (asked through site-1d). Until then the live page `/admin/boutique/promotions` errors, because `promotion_limits` and `promotion_results()` are missing there.

## Session log

### 2026-12-10: admin language per person (CON-97)

- Account menu > "Langue" / "Language": fr or en, per person. Cookie `adm-lang` for the first byte, `admin_prefs.lang` for other devices (ADR 0007, "As built: admin language").
- The frame is translated (sidebar, top bar, account menu, phone bar) and Astryx follows the choice. Page bodies are still French: CON-109 to CON-113, one area each.
- `lib/admin/strings-parity.test.ts` fails when a `{ fr, en }` table lacks a key on one side.
- Checked: `npm run check`, `npm run test:db` (prefs), `scripts/e2e/admin-lang.mjs` and `nav-prefs.mjs` at 1440×900 and 390×844.
- Next: owner's yes for `20261221000101_admin_prefs_lang` on live, then CON-74.

### 2026-12-10: checkout stores only what it priced (CON-99)

- Done: `priceLine` refuses a size or finish the catalogue does not sell (it used to price an unknown size as the first one, an unknown finish without its extra), and writes a catalogue line's title and detail itself, in the client's language. `totals` throws on an unknown delivery zone (it used to charge it as the first zone). `placeOrder` refuses the order with a clear fr/en message when a line no longer prices or the zone is gone, instead of dropping the line quietly. The 4 `it.fails` pins in `lib/shop/order.integrity.test.ts` are now plain tests.
- No price changed: main's `priceLine` and the new one give the same unit, list price, made-to-order and fragile flags for every seed product, size, finish and quantity 1 and 3; a test keeps that check.
- Checks: `npm run check` green (1202 tests). `scripts/e2e/shop.mjs` places an order and reaches the confirmation page at 1440×900 and 390×844. That script, `price-parity.mjs` and `promotions.mjs` also have failures that fail the same way on main in this worktree (no local database configured; a dev-mode hydration warning), so they are not from this change.
- Not done: the cart does not mark a line the catalogue stopped selling; the checkout message asks the client to remove it.
- Owner said yes to merge on 2026-12-10 (AGENTS.md: payment flows). Next step: none; a cart badge for lines no longer sold would be a new issue.
### 2026-12-10: Sentry catches page crashes, without client data (CON-105)

- New error pages: `app/[lang]/error.tsx` and `app/global-error.tsx` (fr/en, "try again" and "home", 44 px), `app/admin/(app)/error.tsx` (menu stays, retry or dashboard). A crash in the browser goes to Sentry; a server crash was already reported by `onRequestError` and is not sent twice.
- Sentry 11 collects cookies, bodies, query strings, local variables and database values by default. `lib/observability/sentry.ts` switches each off; `scrub.ts` removes e-mails, phone numbers, `/suivi/` and `/payer/` tokens and query strings from whatever is left. Both tested.
- Source maps upload, and `release` = commit, only when `SENTRY_AUTH_TOKEN` is set (`next.config.ts`).
- Checks: `npm run check` green (1190 tests); build and `check:secrets` clean; a forced crash (temporary route, removed) showed the right page at 1440×900 and 390×844, fr and en, including a crash of the root layout. The admin error page was type-checked, not opened in a browser (needs a signed-in session).
- Next: the owner sets the Sentry variables in Vercel; then trigger one error on a preview and read it in Sentry to confirm nothing personal arrives.

### 2026-12-09: frame extras: open on spacers, raised glass, double line (CON-84)

- Three new ways to build a frame with its own shape, picked in the studio under "Frame shape": "Between mirror and frame" (solid panel, or open on spacers so the wall shows through), "Raised glass" and "Double line" ("Entre le miroir et le cadre", "Verre surélevé", "Double filet").
- The link gains three optional fields, `ff=open`, `gr=1`, `fd=1` (ADR 0011). Old links read as before; `LINK_VERSION` stays 1.
- Workshop rules (`extrasOf`, to confirm with the workshop): open needs a panel shape; raised glass needs a solid panel; a double line needs a frame. One spacer every 30 cm of glass edge, at least 4.
- Prices (owner-approved 2026-12-09, provisional, editable in Admin > Boutique > Prix): spacer 40 DH each, raised glass +10 % of the glass, double line +60 % of the frame. No migration.
- Shown in the 3D model (spacer bars, riser under raised glass, a second moulding), the flat view, the request picture and rows, and the BOM (double line = twice the moulding; spacers have no stock kind yet).
- Checks: `npm run check` green (1166 tests); `frame-outline` e2e extended, ALL PASSED at 1440×900 and 390×844 (phone clicks during the close-up flight now retry); `studio-link` passes.
### 2026-12-10: each person hides, shows and orders their sidebar (CON-91)

- Done: `admin_prefs` table with RLS and db tests; account menu > "Personnaliser le menu" (switch, drag, arrows per entry, "Rétablir"); a hidden page stays reachable by ⌘K and its link and shows greyed while open. ADR 0007 "As built".
- Checks: `npm run check` green; `scripts/e2e/nav-prefs.mjs` ALL PASSED at 1440×900 and 390×844 (another person's sidebar is checked with the artisan: the manager's login needs a TOTP code the script does not reach).
- Live: migration `20261220000101_admin_prefs` applied 2026-12-10 with the owner's yes (site-1d): RLS on, 4 policies, 1 trigger. Demo not applied: waits on CON-54. Never edit that file again.
- Not checked by the e2e: ⌘K finding a hidden page (search is unchanged, so it still lists it).
- Next step: CON-97.

### 2026-12-10: the admin in black and white (CON-104)

- Done: the admin drops the shop's brass, warm greys, Manrope and Bodoni. Pure greys, ink as the accent, the device's own font, light and dark; status colours unchanged. The public site is untouched. ADR 0011; `docs/ADMIN-DESIGN.md` tokens updated.
- Checks: `npm run check` green. Before and after shots at 1440×900 and 390×844, light and dark, sent to the owner.
- `app/fonts/manrope-latin.woff2` deleted (unused, owner's yes); PDFs keep their own Manrope files.
- Not done: the `--a-brass*` names stay (ink values); renaming is a later clean-up.
- Next step: CON-91.
### 2026-12-10: promotions admin (CON-80)

- Page `/admin/boutique/promotions` (Prix section in the sidebar, "Promotions" in the shop tabs). Tabs En cours / À venir / Terminées; create and edit in a side sheet with a live preview priced by `priceFor` (each covered product at its smallest size, before and after); a warning from 30 % off; Arrêter asks first; Remettre en route; each row shows orders, takings and discount given.
- Owner's decisions (ADR 0006): a cap set by the owner, 50 % and 500 DH to start, 90 % stays the hard ceiling. Owner and manager run promotions; the accountant reads them and their results; only the owner changes the cap, after the second step.
- Migration `20261221000001_promotions_admin.sql`: `promotion_limits` (one row, RLS), a trigger that refuses a promotion over the cap (`promotion_over_cap`), history rows in `activity` for promotions and the cap, `promotion_results()` from `shop_orders.lines`. Applied to live 2026-12-10 with the owner's yes (relayed by site-1d), verified: cap 50 % / 500 DH, RLS on.
- The hourly cron refreshes the shop cache when a promotion started or ended in the last 65 minutes (`turnedSince` in `lib/shop/promoAdmin.ts`), so a planned sale shows on time.
- Tests: `lib/shop/promoAdmin.test.ts`, `lib/admin/nav.test.ts`, `tests/db/promotions_admin.test.ts` (6), browser `npm run e2e:promotions-admin` (23 checks at 1440×900 and 390×844).
- Merged (#178). Next step: open the page on live as the owner.

### 2026-12-09: saved views (CON-90)

- Done: `admin_views` table with RLS and 6 db tests; save from the Clients view bar, find under Clients in the sidebar and phone drawer, rename, share, delete. ADR 0007 has an "As built" section.
- Fixed on the way: a long name in a sidebar row with a "…" menu pushed the row past the sidebar (Astryx grid and link widths, `app/admin/astryx.css`); the phone drawer now closes when a saved view of the same page opens.
- Checks: `npx tsc`, eslint, vitest (`lib/admin/views`, `components/admin/ui`), `tests/db/views.test.ts` 6/6, `scripts/e2e/saved-views.mjs` all passed at 1440×900 and 390×844.
- Live: migration `20261219000101_admin_views` applied 2026-12-10 with the owner's yes (site-1d). Demo not applied: waits on CON-54. Never edit that file again; changes go in a new migration.
- Next step: CON-91.

### 2026-12-09: phone taps on "add" no longer miss on the claustra page (CON-95)

- Cause: the title "Moucharabieh" is one word, and at the desktop minimum of 44 px it is 390 px wide. In a 358 px column it pushed the column and the buy box past the screen (page 406 px wide on a 390 px phone), so a tap at the button's measured spot landed on the buy box. Nothing shifted after load; the page was simply too wide.
- Fix (`app/galerie.css`, phone only): the product title scales with the screen (`clamp(2rem, 10vw, 2.75rem)`) and long words may wrap.
- `scripts/e2e/promotions.mjs` clicks the button again like a person (`b.click`) and checks that the product page does not scroll sideways.
- Checks: `npm run check` green (1151 tests). All 15 product pages, fr and en, at 320 and 390 px: none wider than the screen; "add" lands on claustra and mirror at 320, 390 and 1440. The promotions e2e runs in CI (it needs the seeded local database build); locally it could not show promotions in this worktree.

### 2026-12-09: a frame with its own shape (CON-71)

- A mirror's frame can now have its own outline (rectangle, square, rounded, round, oval, arch, hexagon, octagon, sun, organic) with a solid panel between frame and glass: a round mirror in a square oak frame. Picked in the studio under the frame ("Forme du cadre" / "Frame shape"), with a panel margin of 5 to 40 cm.
- The link gains two optional fields, `fo` and `pm` (ADR 0010). With `fo`, `w`/`h` are the whole panel and the glass is fitted inside (`frameFit` in `lib/mirror.ts`); without it, links read exactly as before. `LINK_VERSION` stays 1; the golden test checks old links get the defaults.
- Shown everywhere: the 3D model (panel with a glass-shaped hole), the flat view, the summary and request rows ("Forme du cadre", "Miroir" with the glass's own size), the workshop BOM.
- Prices (owner-approved 2026-12-09, provisional, "as long as I can edit them later"): panel 650/850/950/1100 DH/m² (black/oak/walnut/brass), outline surcharge 0 to 35 %. All 14 values are rows in Admin > Boutique > Prix; no migration.
- Checks: `npm run check` green (1156 tests). New `scripts/e2e/frame-outline.mjs`, in CI: ALL PASSED at 1440×900 and 390×844; `studio-link` and `price-parity` pass at both sizes.
- Next: CON-84 (spacers, raised glass, double line) adds its fields the same way.

### 2026-12-09: smarter shape upload, a preview before use (CON-70)

- An SVG or DXF file no longer changes the mirror at once. A preview shows the outline read (dashed) and the shape that will be cut; "Utiliser cette forme" / "Use this shape" puts it on the mirror.
- On the way in (`readOutlines` in `lib/customOutline.ts`): gaps up to 3 % of the design's size are closed, specks (2 % or less) ignored, both counted and said. A file with several shapes offers each one (radio chips and an overview); shapes that cross themselves are left out when another can be used.
- Inside curves too tight for the bit are now smoothed at the size asked (`smoothInside`: the tightest inward corner is dropped until the bit reaches every one), marked in brass on the preview, instead of the design being made larger or refused.
- `BIT_RADIUS_MM` is now 12 mm, provisional (ADR 0009): the owner did not know the workshop's limit and asked for the industry standard. Glass needs an inside radius of at least its thickness, and CNC glass shops publish 12 mm for 3–12 mm glass; 3 mm was a wood router-bit limit. When the workshop gives its real limit, change that one constant.
- Checks: `npm run check` green (1124 tests). `custom.mjs` ALL PASSED at 1440×900 and 390×844, with a new broken fixture (`scripts/e2e/fixtures/broken.svg`: gap, speck, slit).

### 2026-12-09: promotions shown across the site (CON-81)

- One price component, `components/shop/Price.tsx`: struck list price, new price, badge; readers hear "avant X, maintenant Y" / "was X, now Y". Used on product cards (catalogue, advice page), product page, 3D studio, cart, checkout, order confirmation and assistant cards. The WhatsApp order message names the old price and the promotion.
- `components/shop/Deal.tsx`: the shop frame puts the public promotions in the page; the browser drops a promotion, its price and the banner the moment it ends, on cached pages too. A start shows after the cache refresh (5 min, CON-80), because visitors cannot read planned promotions. Cart and checkout re-price in the browser with `priceLine`, as the server does.
- Checks: `npm run check` green (1086 tests). New `scripts/e2e/promotions.mjs` (seeded before the build, browser clock moved), run in CI as `e2e:promo`: all passed at 1440×900 and 390×844, including the stored order (841 / 990) and the WhatsApp message. `shop.mjs` and `design-save.mjs` now read the spoken price and `.studio-amount-wrap`.
- Found: on a phone, the claustra product page shifts after scrolling, so a mouse click can miss "Ajouter à ma commande" (with or without promotions): CON-95.

### 2026-12-09: sidebar and Clients prototype (CON-72, for CON-86 and CON-89)

- New dev-only page `/admin/preview/clients` (it returns `notFound()` in production). It runs on made-up clients:
  - a sidebar with sections that fold, a Prix section, saved views and a rail toggled by the `[` key;
  - Clients as Liste / Tableau / Cartes, with the view kept in the URL.
- Screenshots at 1440 and 390 are on the CON-72 canvas: https://claude.ai/artifact/6WoKeKwUiiEPY2Fy4nENxa
- Checks: tsc and eslint are clean on the preview files, and the screenshot run had no console errors.
- The owner approved the prototype on 2026-12-09; ADR 0007 is merged. The real build follows it: CON-86, CON-94 and CON-88 merged, CON-87 (views kit) merged (#161), then CON-89 to CON-91.

### 2026-12-09: views kit (CON-87)

- `lib/admin/views/query.ts`: `defineView`, `parseView`, `writeView` (12 tests). ADR 0007: the address is the truth, the cookie only remembers the layout.
- `components/admin/ui/views/`: ViewBar, ViewTable, ViewBoard, ViewCards, ViewEmpty, fr and en (7 tests, UI SDK `checkPattern` for radio group and menu).
- Preview at `/admin/preview/views` on made-up clients, checked at 1440×900 and 390×844. Not served in production unless `ADMIN_PREVIEW=1`.
- `npm run check` green (1115 tests).
- Known: on a desk the board scrolls sideways past three columns; fine for now, revisit with real Clients data in CON-89.
- Next step: CON-89, move `/admin/clients` onto the kit.
### 2026-12-09: freehand drawing removed from "your own shape" (CON-68)

- `components/studio/CustomShape.tsx`: the "Dessiner la forme" button and the drawing pad are gone; SVG and DXF upload unchanged. Their fr/en text (`lib/site.ts`), the pad CSS and `fromStroke` in `lib/customOutline.ts` are removed.
- Old links and saved designs with a drawn shape still open: the shape is stored as points. A golden test in `lib/customOutline.test.ts` holds an egg drawn before the removal; `scripts/e2e/custom.mjs` opens it from a link.
- Checks: `npm run check` green (1094 tests). `custom.mjs` ALL PASSED at 1440×900 and 390×844. `studio.mjs` locally: the LED glow, camera reset and second-drag checks fail on this machine, as before (see CON-55 entry); CI decides.

### 2026-12-09: price editor review (CON-78)

- A second pass over CON-78 and the CON-83 kit found and fixed:
  - removing a staff account was refused: the append-only trigger also blocked the database's own `on delete set null`. It now allows only that one change, with a db test.
  - `saveShop` (Boutique settings) could silently overwrite a price publish made meanwhile: it now checks `version`.
  - a % typed on one family carried over to the next tab; undo failures were silent; dates could differ between server and browser; the first examples were empty; leaving with unsaved changes gave no warning; restoring the live set published a copy.
  - `NumberField`: UI SDK snaps a typed value to `step` (3,3 % became 3,5 %; 1048 DH became 1050), and in fr-MA a typed "3.3" meant 33. Steps are now the finest allowed value with `largeStep` for big moves, and a "." on French decimal fields becomes ",".
- Found, not fixed (pre-existing): the same trigger bug on invoices, CON-96.
- Checks: `npm run check` 1099 tests; db tests 199/199; `scripts/e2e/prices.mjs` ALL PASSED at 1440×900 and 390×844 (env from `npx supabase status -o json`, so a worktree can run DB e2e without `.env.local`).

### 2026-12-09: form controls (CON-83), price editor started (CON-78)

- CON-83 merged (#154): `components/admin/ui/` now has `FormField`, `NumberField`, `SelectField`, `ConfirmDialog`, `toast()` + `<Toaster />` (mounted in `app/admin/Providers.tsx`). Used on automations wait, billing VAT, client block. Tests with `checkPattern` in `components/admin/ui/kit.test.tsx`; component tests opt in to jsdom with `// @vitest-environment jsdom` (setup: `tests/dom-setup.ts`). New dev dependencies, pinned: jsdom, @testing-library/react, dom, user-event, jest-dom.
- CON-78: `lib/shop/rateEdit.ts` (round to 10 MAD; a % change scales only MAD rates; labels and units for all 43 rates; diff), 15 tests. ADR 0008 accepted, PR #159 merged: migration, Prices page, publish/restore, history, `e2e:prices`.
- Owner delegated the open points: ADR 0008 accepted; rates under 100 MAD round to 5 (others to 10); anti-fog moves with mirror changes. Migration applied to the LOCAL database only.
- Next step: owner's yes to apply `20261218000001_shop_rate_sets.sql` to demo/live; then try the page there. CON-80 (Promotions) can reuse `ConfirmDialog`, `NumberField`, `toast`.

### 2026-12-09: studio Shift + Up on phone (CON-55)

- Cause: each move rewrites the address (`history.replaceState`); Next.js turns it into a router update, and React sometimes drops a key pressed while it renders.
- Fix: `components/studio/Studio.tsx` listens for arrow keys with a plain DOM `keydown` listener on `.studio-view` (latest handler kept in a ref). Same logic.
- Checks: `node scripts/e2e/studio.mjs` on a local production build. The Shift + Up check fails in every run without the fix and passes in every run with it (390×844 ×5, 1440×900 ×4). The LED glow, camera reset, second drag and room-set download checks fail on this machine with or without the fix (load and network); CI green.
- `npm run check`: one run green; a second run under load had 3 geometry tests (`closeup`, `glow`, `mirror`) time out at 5 s.
- Process slip: #150 (STATUS only) was merged while its CI was still running. Main then failed at its merge commit `c742468` on an unrelated race in the `requests.mjs` Today check, fixed by #152. The rule stays "merge only on green".

### 2026-12-09: client stage worked out, never stored (CON-88)

- `lib/clients/stage.ts`: `clientStage(client, events, today)` gives Nouveau contact, Devis envoyé, En commande, Livré, À relancer or Inactif, from requests, quotes and orders. An open order wins, then a sent quote (À relancer from 14 days), then an open request, then the last delivery (Livré for 60 days, À relancer from 6 months). Thresholds are named constants at the top.
- Web orders have no client id: matched by phone through `toE164`. A row tied to another client is never pulled in by a shared phone.
- Checks: `npx vitest run lib/clients/stage.test.ts` 17/17 (written first); tsc and eslint clean. No UI yet: the Clients board will read it.

### 2026-12-09: sidebar rail shows sections, not entries (CON-94)

- `lib/admin/nav.ts`: each section has its own `icon` (Ventes a bag, Atelier a wrench, Prix a badge, Stock a warehouse, Catalogue a library, Pilotage a gauge), never one of its entries' icons; a unit test holds that.
- Shell: on the folded rail a section is one icon; hover, click or Enter opens a flyout of its entries (Astryx `SideNavItem` with children, so arrows and Esc come with it). The section holding the current page shows as selected. Rail goes from 18 icons to 9 for the owner. Open sidebar and phone drawer unchanged.
- Checks: `npm run check` green (three 3D tests timed out once under machine load, passed alone); `scripts/e2e/admin-nav.mjs` ALL PASSED at 1440×900 and 390×844, with rail, flyout, follow, selected and keyboard checks.

### 2026-12-09: sidebar sections that fold (CON-86)

- `lib/admin/ui-cookie.ts`: the one `adm-ui` cookie of ADR 0007 (rail, folded sections, layout per page), zod-checked, salvages a partly wrong value, stays under 1 KB. 8 unit tests.
- `lib/admin/nav.ts`: every section has a stable `key` (never rename one: it is stored in the cookie). New "Prix" section (Tarifs, Promotions) marked `soon`, so it stays hidden until CON-78 and CON-80 ship those pages.
- Shell: sections fold (150 ms, off under reduced motion), the one holding the current page never folds, `[` folds the rail (not while typing), all kept in the cookie and read by the layout, so a reload paints the right state with no jump. The phone drawer folds the same sections and ignores the desk rail. Icons move a little on hover (tap, lift, turn, pop; `admin.css`).
- Checks: `npm run check` green; `scripts/e2e/admin-nav.mjs` ALL PASSED at 1440×900 and 390×844, with new fold, rail, reload and drawer checks.

### 2026-12-09: promotions engine (CON-79)

- ADR 0006: one `promotions` table, applied only inside `priceFor`, best single discount per line, copied onto the order.
- `lib/shop/promotions.ts` (pure, 17 unit tests), `priceFor(c, rates, deal)` returns `was` and `promotion`. `priceLine` now prices studio pieces through `priceFor` too.
- Checkout loads promotions (public ones cached with the "shop" tag, a typed code looked up on the server) and stores `was` and `promo` in `shop_orders.lines`. `convert_shop_order` writes list price plus `discount_c`.
- Not done here: the admin screen (CON-80), struck-through prices on pages and a code field in the checkout form (CON-81). Until CON-81 only the checkout applies promotions.
- `lib/db/types.ts`: only the `promotions` table was added by hand. `npm run db:types` on the shared local database pulls in other branches' tables.
- Visitors can read a promotion only once it has started (`starts_at <= now()` in the policy), so a planned sale stays private until its day.
- CI "database e2e" failed on a fresh `supabase start`: migrations run in one session, so the earlier 4-argument `pg_temp.swap` made this migration's 3-argument `swap` ambiguous. The helper is now `pg_temp.swap_promo`.
- CI then failed in the shop browser test: `test:db` had left running public promotions, so checkout took 15 % off. Test promotions now name a product that does not exist (`test-no-such-piece`).
- Merged #147 as `8911f93` after the live migration (applied by site-1d with the owner's yes). CON-44 (#148, `406eb52`): CI now runs `e2e:requests`.
- Admin screen (CON-72/CON-80): keep `promotions.name` as it is (not null); the screen generates the name. "Arrêter" is an update to `active = false`.

### 2026-12-09: one Orders list (CON-42 part 2); CON-61 and CON-42 part 1 merged
- Merged #143 (CON-61) as `d457bf3` and #141 (CON-42 part 1) as `6b54fea`.
- CON-42 part 2: `/admin/orders` lists atelier orders (`orders`) and web orders (`shop_orders`) together, newest first, on five stages: En cours, À confirmer (new web orders), À encaisser, Livrées, Annulées. Rules in `lib/orders/list.ts` (pure, tested). Old `?tab=` links keep working.
- A web order turned into atelier work is listed once, as the atelier order (`shop_orders` read with `orders(id)` and `.is("orders", null)`).
- Amounts: atelier in centimes (`formatMAD`), web in whole dirhams (`mad`). The list only displays them; nothing is priced here.
- Paging over two tables: each page reads `page × 30 + 1` rows from both and merges, so pages stop at 30.
- `/admin/commandes` stays for now (shop filters, payment method). Retiring it: CON-82.
- Checked: `npm run check` exit 0; `next build`; e2e bridge (34), quotes (58), admin-nav (52/45) at 1440×900 and 390×844. `admin-nav` needs `node scripts/db/dev-root.mjs` once per worktree (writes the gitignored `scripts/db/.dev-root.json`).

### 2026-12-09: CON-48 merged, CON-62 counting
- CON-48 (#134) merged as `f50a7cd`: the owner published the room sets, lived-in rooms show a draped cloth under the mirror.
- CON-62: `NEXT_PUBLIC_POSTHOG_KEY` is set in Vercel production. The first production `$pageview` arrived on 2026-12-09, so counting starts that day. `studio_perf` itself was not seen yet: check that it exists before running the queries on 2026-12-23 (`docs/quality/METRICS.md`).

### 2026-12-07: order page as tabs (CON-42 part 1); "Save again" (CON-60)

- Merged #139 (CON-60): "Save again" saves over the same link when this browser made it; someone else's link still makes a new one. The token lives in tab storage, never in the address. CI failed twice on test timing (late studio address, a missed click on a moving button); the test now waits and retries the press, result checks unchanged.
- CON-42 part 1, the order page: a header with one primary action (the next step, from `lib/orders/next.ts`), a four-step stepper, and five tabs (Paiements, Fabrication, Livraison, Documents, Historique) instead of eleven cards. Tabs are links (`?tab=`), so only the open tab renders. Old `#livraison` / `#materiaux` links still land on their tab, and links across the admin now carry `?tab=`.
- The page pins the tab it opened on into the address. Without that, recording the deposit moved the person from Paiements to Fabrication under their hand.
- Phone fix in `admin.css`: `.stack`, `.stack-s` and `.detail-grid` now use `minmax(0, 1fr)`. A bare grid sized its column to the widest child, so the tab bar pushed the order page about 90 px past a 390 px screen.
- Checked: `npm run check` exit 0; `e2e:quotes production deliveries invoices paylinks gallery clientlink aftersales stock client-reviews` all green at 1440×900 and 390×844 on the local database (paylinks needs the test CMI values in its header). New checks: no sideways scroll on the order page, open tab in sight.
- Not done: step labels truncate at 390 px ("Confi…"); part 2 (one Orders list with a stage filter).
- Next: merge CON-42 part 1 on green CI, then part 2, then CON-43.

### 2026-12-07: a saved design keeps where it started (CON-61)

- The design document has an optional `context: { from, upload }`: the catalogue product the studio was opened from and the client's picture stored on the server. The studio puts it in the document, so a saved link opens on the same product (and its catalogue price) and picture. Added inside version 1 (ADR 0001 addendum): older documents open as before.
- Checked: `npm run check` exit 0; `next build` and `check:secrets` clean; `e2e:design` green at 1440×900 and 390×844 with a new catalogue case. One full two-size run makes 18 saves against the 30-per-hour limit per visitor; repeated local runs hit it (clear `design:<hash>` rows in the local `rate_limits` table).

### 2026-12-07: studio baselines prepared (CON-62)

- No field data exists yet: CON-9 merged today, and the PostHog key in Vercel production is unconfirmed. The baselines cannot be written before 14 days of production visits.
- Found: `studio_perf` carries no address, so preview and test visits could not be told apart from production. Every event now carries `env` (`NEXT_PUBLIC_VERCEL_ENV`, or `local`), in `lib/analytics/send.ts`.
- `docs/quality/METRICS.md` has the empty baseline tables, the HogQL queries to fill them, and the rules for targets, written before the data.
- Checked: `npm run check` passed in `../site-con-62`.
- Next: once the key is set and this is live, confirm one event with `env = production`, write the start date in METRICS.md, and run the queries 14 days later.

### 2026-12-06 (late): request detail as a conversation (CON-66)

- Merged #137 (CON-65) and #136 (CON-9) on green CI; both Done in Linear.
- CON-66: the request page uses the kit `PageHeader` with one reply button (WhatsApp, else call, else e-mail) and the rest in the "…" menu. On a phone that button sits in a `StickyAction` above the tab bar. The client's message opens the "Conversation" timeline.
- Kit fix found on the way: `--adm-tabbar-h` was never set, so every `StickyAction` hid under the phone tab bar. It is now set in `admin.css` (57 px below 768 px, 0 above).
- Checked: `npm run check` exit 0; `e2e:requests`, `e2e:quotes`, `e2e:aftersales` green at 1440×900 and 390×844 on the local database.
- Next: CON-42 Orders.

### 2026-12-06: cleanup (CON-65)

- Deleted `app/admin/(app)/requests/AutoSubmit.tsx`: unused since the Inbox (#135), nothing imports it.
- This file brought up to date: #135 merged, #134 and #136 in flight, the owner's standing yes on merges.
- The shared `site/` checkout sits on `alaerattale001/con-39-admin-redesign-foundation`, merged long ago as #118, with several sessions on it. Each task works in its own `../site-<issue>` worktree; leave `site/` alone until those sessions finish, then switch it to `main`.

### 2026-12-07 (CON-9)

- Merged current main into the feature branch and added the French entry path to the flat-view browser test. Production build and studio browser checks passed at 390×844 and 1440×900 with WebGL available and disabled.
- All six telemetry unit tests passed. A French visit from `/fr/creer` sent one HTTP beacon to a local collector after two exit signals. The payload contained only the expected timing, quality, fallback and sender properties.
- Lint and type checking passed. The full unit run had 998 passes and two failures in the existing Oujda reminder-time assertions. Capability generation, admin token and theme checks, and room budgets passed separately.
- Next: publish the feature branch, open the PR, verify CI and an actual preview event in PostHog, and obtain review. The production collection start is unverified. CON-62 tracks the two-week field baseline.

### 2026-12-04: one Inbox (CON-41)

- `/admin/requests` is now the one Inbox: atelier requests, shop messages (leads), web orders to confirm, reviews and after-sales, in one list. Tabs À traiter / En cours / Tout with counts; one chip per source; search by name, phone or number. Anything waiting more than 24 h is red and on top.
- Pure rules in `lib/admin/inbox.ts` (16 tests): which status sits in which tab, lateness, sort, paging, the address. Old addresses keep working: `?tab=new|waiting|quoted|won|lost|spam`, and `/admin/demandes` now redirects to `?kind=lead`.
- Reading lives in `app/admin/(app)/requests/load.ts`: each source in parallel, at most 300 rows each.
- `requests.mjs`: studio selectors were stale since the studio redesign (#132), because the script is not in CI (CON-64). The 44 px check now runs on phone only, as on the other admin scripts (CON-46). Inbox rows are found by this run's phone number, as a shared local database holds hundreds of late requests.
- Proof: `npm run check` green (993 tests). `e2e:requests` and `admin-nav` pass at 1440×900 and 390×844.
- Left: `requests/AutoSubmit.tsx` is now unused (CON-65, needs the owner's yes to delete). Request detail as a conversation is CON-66.
- Next: CON-66, then CON-42 Orders.

### 2026-12-04 (early): e2e scripts that hid failures (CON-59)

- Six scripts ended with a bare `done()`: `bridge`, `client-reviews`, `invoices`, `push`, `reviews`, `whatsapp`. They printed FAIL but exited 0, and could hang for hours. `bridge` runs in CI, so its check could never go red. All six now end with `process.exit(done() ? 1 : 0)`.
- Guard: `lib/e2e/exitRule.test.ts` runs in `npm run check` and fails if any script that uses `checker()` forgets this. Rule written in `runbooks/testing.md`.
- The fix exposed two timing failures, both fixed: `client-reviews` read the publish button before the loading skeleton was gone; `bridge` gave a second browser only 5 s to show the sign-in form on CI.
- Proof: a forced failure in `client-reviews` exits 1 at once. `client-reviews`, `reviews` and `invoices` pass at 1440 and 390. CI green on `b448054`, including `e2e:bridge`. `push` and `whatsapp` were not run (they need the fake services).
- Locally, `bridge` fails if the shared local database lags behind `main`'s migrations. Run `npx supabase migration up --local` first (noted in CON-51).
- Next: CON-41 Inbox.

### 2026-12-03 (night): studio field numbers (CON-9)

- Done: one `studio_perf` event per studio visit, sent to PostHog when the visitor leaves (`lib/analytics/studioPerf.ts`, `components/studio/fieldStats.ts`). Fields and meaning: `docs/quality/METRICS.md`. Browser test `scripts/e2e/studio-perf.mjs`, in CI, at both sizes.
- Found and fixed: without WebGL the whole studio page failed ("This page couldn't load"). The Canvas's `fallback` prop never showed the flat drawing (it is canvas content, always mounted). A small error boundary (`SceneGuard` in `Scene.tsx`) now shows it, and other 3D errors also go to Sentry. The test checks this with WebGL turned off.
- Not done: nothing is counted until `NEXT_PUBLIC_POSTHOG_KEY` is set in Vercel production (owner). Baselines after two weeks: CON-62.
- Next: CON-53.

### 2026-12-03 (late night): UI SDK and the agent bridge (CON-46)

- Done: `@ui-sdk/core` and `@ui-sdk/react` 0.1.0-beta.24 pinned (ADR 0005). Kit `components/admin/ui/` (Segmented, Menu). Theme switch and the account menu moved to it. `window.agent` bridge in dev and preview only; sign-out has `data-agent-confirm` and is refused to an agent.
- Checks: `npm run check` green; `npm run build` green; `check:secrets` ok; a `next start` build has no `window.agent` and never fetches the bridge chunk. e2e `admin-agent.mjs` (bridge, keyboard, refusal) and `admin-nav.mjs` pass at 1440 and 390.
- #120 (CON-40) merged as `732a17d`; `main` merged into #125 and #125 retargeted to `main`.
- Next: each area PR (CON-41 Inbox first, then CON-42, CON-43) moves its controls to the kit and marks write controls `data-agent-confirm`.

### 2026-12-03 (night): admin redesign, shell (CON-40)

- #118 (CON-39) merged with the owner's yes. `main` merged into #120 twice; conflicts were the CON-39 squash, same content.
- `scripts/check-admin-tokens.mjs` skips the token files and vendored Bklit. CI does not run `npm run check`'s extra gates yet (CON-49).
- CI "database e2e" was red on #120: `quotes.mjs` asked the desk sidebar for 44 px rows. Now nav sizes are checked on phone only, as in `admin.mjs` (44 px is the touch rule).
- Local sweep at 1440 and 390 against `next dev`: admin, admin-nav, admin-agent, dashboard, deliveries, visits, stock, aftersales, client-reviews, keyboard, motion and quotes pass. Reruns were needed for cold compiles and the anti-robot timer (CON-51).
- Found on the way, both already on `main`: five e2e scripts exit 0 when a check fails and can hang after finishing (CON-59, urgent); `send()` in `scripts/e2e/browser.mjs` has no time limit (CON-51).
- Next step: CI green on #120, merge, then merge `main` into #125, retarget it to `main`, CI, merge.

### 2026-12-03 (night): merge, migrate, clean up

- With the owner's yes: merged #126, #121, #122, #129, #123, #124, #127 and #128, each with CI green. Each migration went to live right after its code merged, dry run first (`npx supabase db push --linked --dry-run`, then `--yes`). `npx supabase migration list --linked` on live now matches `main`.
- Room sets: `node scripts/rooms/publish.mjs --yes` uploaded all 75 files (112 MB) to the live `room-sets` bucket. #129 points the manifest there. Spot check: right content type, one-year cache, size and sha256 match.
- Demo not changed: it holds admin-v2 migrations that `main` lacks and misses `main`'s `20261207*` to `20261216*`. Logged as CON-54.
- Lesson: `gh pr merge --delete-branch` on the base of a stacked PR **closes** the PR stacked on it. #127 was closed that way and reopened. Retarget stacked PRs to `main` before merging their base. Added to `docs/runbooks/release.md`.
- Flaky `e2e:quotes`: it read the order page as soon as the address changed, before the page had drawn. Now waits for the page (in #128).
- `docs/runbooks/db.md`: real project names, and the order of steps used tonight.
- Next step: CON-19.

### 2026-12-03 (studio, evening)

- Found the P4 close-out work on `chore/close-p4`, in a macOS temp folder with uncommitted changes. Moved the worktree to `../site-close-p4`, committed, pushed. Linear: CON-47 (the close-out) and CON-48 (lived-in looks like furnished).
- The living-room throw fell through the sofa and the floor. Cause: the shell's floor and walls face away from the room, and Blender's cloth passes through a face from its back. `drape()` now lands cloth on solid blocks behind them.
- The throw's linen scan maps pushed `living` to 5.00 / 5 MB. Colour map only now: 4.46 / 5 MB.
- Finding (CON-48): the studio looks over the back of the sofa, so lived-in cues on the sofa barely show. Lived-in cues go inside the default shot from now on.
- Checks: `npm run check` green. Studio e2e 112/112 at 1440 and 117/117 at 390; studio-link and lights-on also pass. Under heavy CPU load some timing-based checks fail now and then: evidence added to CON-45.
- PR #130 opened for CON-47, now In Review.
- Merged `origin/main` (CON-14, CON-17, CON-39) into `chore/close-p4`. The new room manifest `lib/roomFiles.json` had the old `living` hashes: regenerated with `node scripts/rooms/manifest.mjs`, `--check` passes.
- Merged `origin/main` again: CON-14 (#129) now loads room sets from the live storage bucket, so the manifest takes main's storage addresses. The new `living.glb`, `living-lite.glb` and `living-probe.hdr` must be published before the merge, or production keeps the old living room.
- Owner checked the preview and said yes to merge.
- The owner ran `publish.mjs --yes` with the new secret key (`sb_secret_`, it works in place of the legacy service_role key). The 3 new `living` files are in storage, and each one's hash matches its file in `public/rooms/`. `docs/runbooks/assets.md` now says where to find the key.
- Next step: merge PR #130 once CI is green. Then CON-48 room by room, in worktree `../site-con-48`.

### 2026-12-03 (late night)

- PR #119 (CON-7) merged with the owner's yes.
- CON-14, step 1 of ADR 0003: `lib/roomFiles.json` manifest tells the studio where each set file is; `scripts/rooms/manifest.mjs` and `publish.mjs`; `room-sets` bucket (public read, service-key write only) with `tests/db/roomsets.test.ts`; `budget.mjs` reads the manifest; `e2e:studio` checks each set comes from the manifest's base.
- Proven locally: published all 75 files to the local bucket, built, `e2e:studio` passed at 1440 (116 checks) and 390 (121), every set downloaded from storage. Committed manifest stays on `/rooms/`.
- PR #103 (salon and style sets, CON-26) is already merged: main holds all 75 room files, nothing left to rebase.
- Next step: owner merges the CON-14 PR, then runs the two remote steps.
- CON-7 (PR #119) merged. CON-14 (PR #121): CI green, waits for the owner.
- CON-17: `lib/design/document.ts`, the design document (ADR 0001). A versioned value: room, style, décor, floor, wall, wall size and `items[]` (a piece, where it hangs, its tilt). `fromAddress` reads any studio address into it, `toAddress` writes it back, `parseDocument` checks one kept as JSON with the same limits as a link. The studio hook now reads and writes the address through it.
- Proven: for every link in the fixtures, the address the studio writes is character for character the one it wrote before (a test keeps the old logic as the oracle). One fix on purpose: piece links now keep style, décor and floor (before, `?type=neon&st=riad` lost the riad style on the next change).
- Checks: `npm run check` green (60 link and document tests, room budget ok), build ok; studio e2e, studio-link e2e and price parity pass at 1440×900 and 390×844 on a local production build.
- Flaky: the first studio e2e run failed 4 camera and LED-glow checks at both sizes; the rerun passed all. Logged as CON-45 (Backlog).
- Next step: owner merges the CON-17 PR; then CON-18.
### 2026-12-03 (late night, CON-18)
- New migration `20261215000002_designs.sql`. Visitors reach a design only by its 64-hex token, through `save_design`, `open_design` and `update_design`. The team can read designs but not write them. Saves are rate-limited per visitor and site-wide.
- `tests/db/designs.test.ts`: 8 cases, all pass. They caught a real hole: the shape check returned null for a document with no `items`, and a null check lets the row in. Fixed with `coalesce(…, false)`, and the rule is now in `docs/runbooks/db.md`.
- How it was tested: the Mac disk was nearly full, so there was no room for a second local Supabase. The migration was applied to the shared local database for the test run, then dropped again, so the shared DB is as before.
- `lib/db/types.ts` was edited by hand for the new table and functions. Regenerating from the shared DB would have pulled in other branches' schema.
- Next step: CON-19, the studio's "save my design" button (server action, `ipHash`, `parseDocument`). It needs CON-17 (PR #122) merged first.
### 2026-12-03 (late night, CON-24)
- CON-24: "Créer la commande atelier" on `/admin/commandes/[ref]`. One database function, `convert_shop_order`, creates or finds the client, the atelier order, its lines (plus delivery) and the "created" event, all or nothing. Amounts are copied as charged, never re-priced; lines that do not add up are refused. A second call returns the same atelier order. Once converted, the web order shows a link to it instead of the button.
- Money taken on the website is not copied into payments (no method or date exists for it); both screens say to record it by hand. Follow-up: CON-52 (needs the owner's yes: payment flows).
- Checks: `tests/db/convert.test.ts` 6 pass, `tests/db/shoplink.test.ts` 5 pass (migrations applied to the local DB for the run, then removed again); `lib/admin/convert.test.ts` 4 pass; `npm run check` exit 0, 870 tests; the browser walk `scripts/e2e/bridge.mjs` passes at 1440×900 and 390×844 on a production build (it ships with CON-25).
- Next step: CON-25, put `scripts/e2e/bridge.mjs` in `package.json` and CI.
### 2026-12-03 (late night, CON-25)
- CON-25: `npm run e2e:bridge` (`scripts/e2e/bridge.mjs`) runs in the CI "database e2e" job and is listed in `docs/runbooks/testing.md`. It writes a web order into the local database (checkout itself is proven by `e2e:shop`), converts it with real clicks as staff, and checks client, lines, total, deposit, the money-taken-online notice and event, the link back, and that a second tab converting the same old page lands on the same atelier order. Both sizes, 44 px targets, no sideways scroll.
- Checks: passes at 1440×900 and 390×844 on a production build.
- Next step: owner merges #124, #127, then this PR, in that order.
### 2026-12-03 (late night, CON-23)
- CON-23: new column `orders.shop_order_id`, unique, with a foreign key to `shop_orders` (`on delete restrict`). Only the server can set it: `authenticated` may update only status, due date and note on orders. Test `tests/db/shoplink.test.ts`: 5 cases pass.
- Tested the same way as CON-18: the migration was applied to the shared local DB for the run, then dropped again.
- On the shared local DB, 3 tests in `tests/db/roles.test.ts` fail with or without this column. The likely cause is the schema of other branches on that DB. CI runs a clean DB.
- Next step: CON-24, the "convert to atelier order" function and button on `/admin/commandes/[ref]`. It can start on top of this branch.

### 2026-12-03 (night)

- PR #117 (CON-16) merged with the owner's yes.
- CON-7, PR #119: new CI job "database e2e" starts a local Supabase, seeds the logins, runs `test:db`, builds, then `e2e:shop`, `e2e:price` and `e2e:quotes`. About 13 minutes, in parallel with "check" (about 15), so a PR takes no longer.
- `e2e:quotes` was stale (the studio's quote button had changed); fixed. Passes at 1440 and 390 locally and in CI.
- Gap found and closed: with the server charging 100 MAD more than the page showed, the database job still passed. `e2e:shop` now reads the stored order subtotal from the local database and compares it with the page. Proven in CI: red with the wrong price, green after the revert.
- Next step: owner merges PR #119. Then CON-14.

### 2026-12-03 (night): admin redesign, stage 1 (CON-39)

- Owner: the admin is ugly and hard to use. Decisions: Astryx components, Tailwind 4, Bklit charts, `motion`; atelier and web shop merge into one Inbox and one Orders list; ship one area per PR. PR #114 (Admin v2) and #116 (CON-8) merged.
- Done on `alaerattale001/con-39-admin-kit`, in its own worktree `../site-con-39` so it never mixes with other sessions' work in `site/`:
  - ADR 0004 and the spec `specs/2026-12-03-admin-redesign.md` (audit, principles, motion, target navigation).
  - Tailwind 4 and the Astryx Interya theme, loaded only by `app/admin/layout.tsx`.
  - Kit in `components/admin/ui/` with pure helpers in `lib/admin/ui/` (tested).
  - Phone touch targets: Astryx controls grow to 44 px under 640 px wide (`app/admin/astryx.css`). Old `admin.css` form rules skip Astryx fields.
- Not done: the command palette (moves with the shell, CON-40). No page uses the kit yet.
- Note: branch `alaerattale001/con-39-admin-redesign-foundation` holds the CON-16 commits made from `site/`; it is not the CON-39 branch.

### 2026-12-03 (evening)

- PR #115 merged (docs). Owner created the Linear initiative and renamed the team to "Interya"; all six projects are now in the initiative.
- CON-8: CI runs `node scripts/rooms/budget.mjs` after typecheck.
- PR #116 (CON-8) merged with the owner's yes.
- CON-16: `lib/linkVersion.ts`. No `v` in an address means version 1; writers leave `v` out while it is the only version. Golden tests in `lib/linkFormat.golden.test.ts`, snapshot recorded before the change.
- Note: someone else had uncommitted admin redesign work in the main checkout (astryx, ADR 0004, `components/admin/`). Not touched, not committed.
- Next step: owner reviews and merges the CON-16 PR. Then CON-7.

### 2026-12-03 (later)

- Owner decisions:
  - Merge PR #115. PR #103 waits.
  - ADR 0001, 0002 and 0003 accepted. Database e2e in CI (CON-7) accepted.
- Done:
  - Deleted 39 local branches whose work is on GitHub (CON-12). The list with their last commits is in `.git/deleted-branches-2026-12-03.txt`.
  - Onboarding issues CON-1 to CON-4 cancelled.
- Not done: the Linear initiative and team rename (browser extension not connected).
- Next step: CON-8, on a new branch from `origin/main`.

### 2026-12-03

- Done:
  - Strategy approved by the owner.
  - Git safety check (CON-6):
    - `feat/visualizer-salon` is pushed and matches the remote.
    - Local `main` is fast-forwarded to `origin/main`.
  - `docs/foundations`: AGENTS.md is the one rules file for every AI and person, CLAUDE.md points to it, this docs tree exists. PR #115.
  - Linear setup (CON-38): labels, six projects with milestones, issues CON-5 to CON-37 with "blocked by" links, three documents. `docs/TODO.md` now points to Linear.

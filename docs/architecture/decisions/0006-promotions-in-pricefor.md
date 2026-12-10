# 0006. Promotions: one table, applied only inside priceFor, copied onto orders

- Status: Accepted (design approved by the owner on 2026-12-09; the details marked "proposed" below wait for the owner's look on the pull request)
- Date: 2026-12-09
- Decided by: the owner (pricing rules and data model are on the "ask first" list)
- Linear: CON-79 (engine), CON-80 (admin screen), CON-81 (showing it on the site)

## Context

- The site has no promotions. The only discount is a manager's line discount on a quote (`quote_lines.discount_c`, copied to `order_items.discount_c`).
- Every price comes from `priceFor` in `lib/shop/pricing.ts` (house rule). The checkout re-prices each line on the server with `priceLine` in `lib/shop/order.ts` and never trusts the browser. Studio pieces in `priceLine` called `mirrorEstimate` and `pieceEstimate` directly, so they skipped `priceFor`.
- A web order stores its lines as JSON in `shop_orders.lines`. `convert_shop_order` (ADR 0002) copies them into `order_items` and refuses when the lines do not add up to the stored subtotal. Invoices already handle `order_items.discount_c`.
- The owner wants to set a discount once and have the product page, lists, studio, cart, checkout, WhatsApp message, order and invoice all follow, with no code change.

## Options

1. **One `promotions` table, applied only in `priceFor`.** Good: one place decides every price, so every screen agrees and the server re-prices the same way. Works for made-to-measure estimates. Bad: needs a table, a migration and a change to the price function.
2. **An "old price" typed on each product.** Good: no new table. Bad: manual, drifts, says nothing about made-to-measure, and the old price can be invented.
3. **Codes only, checked at checkout.** Good: small. Bad: nothing shows on the site; the price the visitor sees differs from what they pay.

## Decision

Option 1. A promotion is a row in `promotions`, and `priceFor` is the only code that applies one. No stacking: on each line, the single promotion that takes the most off wins. Every order line keeps a copy of the discount it got, so a promotion changed or switched off later never changes a past order.

### The rules

- **What a promotion covers** (`scope`):
  - `all`: everything.
  - `categories`: a catalogue family (`miroirs`, `neons`, …). It also covers a studio piece of that family: a made-to-measure mirror is a mirror.
  - `products`: chosen catalogue products by slug, and a studio piece that keeps that product's catalogue price.
  - `custom`: every made-to-measure estimate from the studio.
- **How much:** `percent` (1 to 90) or `amount` in dirhams per piece.
- **When:** from `starts_at` (included) to `ends_at` (excluded). `ends_at` may be empty: it runs until switched off.
- **Code:** optional. A promotion with a code applies only when the visitor typed that code (letters and digits, case ignored). A promotion without a code applies to everyone.
- **On/off:** `active`. Switching off is how a promotion ends early. Rows are never deleted, so past orders can still point at them.
- **No stacking:** on each line, the eligible promotion with the largest discount on that line wins. On a tie, the one that ends first, then the lower id, so the result never depends on database order.
- **Proposed: rounding.** Percent off is rounded to the nearest whole dirham, per piece: 15 % of 995 DH is 149 DH off, so 846 DH. An amount larger than the price takes the price to 0, never below. The new price is not pushed onto the "ends in 0 or 90" grid: the owner's 10 % reads as 10 %.
- **Proposed: estimates.** A made-to-measure estimate keeps its range: low and high move by the same share as the price.
- **Proposed: cap.** The database refuses more than 90 % off, as a guard against a typo. The owner can lift it.
- **Decided by the owner on 2026-12-10 (CON-80): the owner's cap.** The owner sets a cap: by default 50 % for a percent promotion and 500 DH per piece for an amount. The database refuses a promotion that is on and above the cap (`promotion_over_cap`), whatever the screen sent. The 90 % ceiling stays. Only the owner (`company.manage`, after the second sign-in step) changes the cap. The admin preview warns from 30 % off; the warning is only a hint. The cap lives in its own one-row table, `promotion_limits`, and not in `shop_settings`, because managers may write `shop_settings` and the cap is the owner's alone. Lowering the cap never blocks switching off or renaming a promotion that already runs above it.
- **Decided by the owner on 2026-12-10 (CON-80): who runs promotions.** Owner and manager (`catalogue.write`, after the second step) create, change and switch them. Staff, accountant and artisan read only.

### Where it lives

- `promotions` table (migration `20261217000001_promotions.sql`): row-level security. Visitors read only promotions that are on, without a code, and not yet ended. The team reads all. Owner and manager (`catalogue.write`) create and change them. Nobody deletes.
- `lib/shop/promotions.ts`: pure functions. `bestPromotion` picks the winner for one line. `priceFor` takes the promotions and the moment as a third argument and returns `was` (the list price) and `promotion` (id, name, code, amount off per piece) next to the new `unit`.
- `priceLine` sends studio pieces through `priceFor` too.
- `CartLine` carries `was` and `promo`. They go into `shop_orders.lines` as they are, so the order keeps its copy with no new column.
- `convert_shop_order` writes `unit_c` at the list price and the promotion into `discount_c`, so the atelier order and its invoice show "list price, minus discount", with the same total as before.
- The checkout reads promotions on the server: the public ones (cached with the shop tag) plus, when the visitor typed a code, that code's promotion through the service client.

## Consequences

- Easier: one change in one table moves every price on the site; the server and the screen can never disagree, because both ask `priceFor`.
- Easier: CON-80 (admin screen) and CON-81 (struck-through price everywhere) build on this without touching prices.
- Harder: every caller that shows a price must pass the promotions to `priceFor`, or it shows the list price. CON-81 wires the pages; until then only the checkout applies promotions, and the cart shows the new price after it is placed.
- Cached pages (CON-81): the shop frame (`components/shop/Shell.tsx`) puts the public promotions into the page, with the moment it was built. `useDeal` in `components/shop/Deal.tsx` works out in the browser which promotions run now and prices with `priceFor` again, so a cached page drops a promotion, its struck price and its banner by itself the moment the promotion ends, with no rebuild. A promotion that starts later is not in the page: visitors may read only running promotions (row-level security), so planned sales stay private. A start shows once the page is refreshed: the shop cache keeps promotions for 5 minutes, and the refresh when one starts or ends is CON-80. CON-80: every change in the admin refreshes the shop cache at once; a scheduled start or end is picked up by the hourly `/api/cron`, which refreshes the shop cache when a start or end passed in the last hour. A sale planned in advance therefore shows within about an hour of its start (an exact-minute refresh would need a new scheduler, which was not worth it). Each create, change and switch writes a row to `activity`, and `promotion_results()` gives orders and money per promotion from the copy each web order keeps.
- One price look (CON-81): `components/shop/Price.tsx` draws every public price: the list price struck through, the new price and a badge, and screen readers hear "was X, now Y" / "avant X, maintenant Y". The cart and the checkout price their lines again with `priceLine` in the browser, so the screen shows what the server will charge. The product page's structured data (JSON-LD for search engines) still gives the list price.
- Undo: switch every promotion off. The code path with no promotions gives exactly today's prices (unit tests prove it). To remove it entirely, drop the table and the third argument of `priceFor`; past orders keep their copy in `lines`.
- The migration must be applied to the live database (owner's yes) before the code that reads `promotions` is merged. The checkout treats a missing table as "no promotions", so the order of the two is not dangerous, but it is still asked.

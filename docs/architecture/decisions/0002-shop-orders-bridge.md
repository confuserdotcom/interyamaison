# 0002. Website orders reach the atelier through a "convert to atelier order" action

- Status: Accepted (owner, 2026-12-03)
- Date: 2026-12-03
- Decided by: the owner (pending)
- Linear: project "Commerce to atelier bridge"

## Context

There are two order tables:

| Table | Created by | Admin page | Linked to |
|---|---|---|---|
| `shop_orders` | website checkout (`placeOrder` in `app/[lang]/commande/actions.ts`) | `/admin/commandes` | nothing: no client row, lines are JSON |
| `orders` | an accepted quote | `/admin/orders` | client, request, quote, production, deliveries, invoices, after-sales |

No code turns a `shop_orders` row into an `orders` row (checked: `app/admin/(app)/commandes/actions.ts` never writes `orders`). A made-to-measure piece bought online has to be typed in again by hand to be produced, delivered, invoiced and followed up. That risks mistakes in sizes and money. How staff handle it today has not been checked with them yet.

## Options

1. **An admin action on `/admin/commandes/<ref>`: "Convert to atelier order".** It finds or creates the client (by phone or e-mail), creates the `orders` row with the lines and the design copy, keeps the price already paid, and links both ways (`shop_orders.order_id`). The website order stays as the record of the sale.
   - Good: small, safe, can be tried on one order; staff stay in control; nothing changes for the client.
   - Bad: one more click per order; two rows for one sale.
2. **Merge into one table.** Every website order becomes an `orders` row at checkout.
   - Good: one list, one model.
   - Bad: a big migration on tables that hold real money; changes checkout, the admin and the client pages at once; hard to undo.
3. **Create the atelier order automatically at checkout.**
   - Good: no click.
   - Bad: makes atelier orders for things that are only resold from stock, and for orders that are never paid.

## Decision

Option 1, if the owner agrees. Automatic conversion for some products can come later, once the action has been used for real.

## Consequences

- A migration adds the link column(s) and their row-level security; a test in `tests/db/` proves staff can convert and nobody else can.
  - Done in CON-23: `orders.shop_order_id` (unique, foreign key to `shop_orders`, `on delete restrict`), migration `20261216000001_orders_shop_link.sql`, test `tests/db/shoplink.test.ts`. The link lives on `orders` only: one column, and the unique constraint itself refuses a second conversion.
- The conversion never changes the price: it copies what the server charged.
  - Done in CON-24: `public.convert_shop_order(ref, version, phone)`, migration `20261216000002_convert_shop_order.sql`, test `tests/db/convert.test.ts`. Amounts are copied dirhams to centimes. If the stored lines do not add up to the stored total, nothing is created (`totals_mismatch`).
- Converting twice never makes a second atelier order. Decided in CON-24: a second call returns the atelier order made the first time, instead of an error, so a double click or a retry after a lost answer is harmless. The unique link column is the backstop.
- The client is found by phone (E.164), then by e-mail, else created, the same way `submit_request` does it.
- Money already taken on the website is not written into the atelier order's payments. The website keeps no method or date for it, and inventing them would make the ledger lie. The screen tells the team to record it by hand; the amount is kept on the "created" event. Carrying it over properly is CON-52, which needs the owner's yes (payment flows).
- An e2e test walks it: place a website order, convert it, see it on the production board.
- To undo: hide the button; the links are harmless.

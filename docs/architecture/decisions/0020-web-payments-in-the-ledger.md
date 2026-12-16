# 0020. Web payments are rows in the atelier payments ledger

- Status: Accepted
- Date: 2026-12-15
- Decided by: the owner (yes on 2026-12-15, audit decision 1 "one money ledger")
- Linear: CON-52 (audit finding F04, follows ADR 0018)

## Context

Money for a web order (`shop_orders`) lived in one number, `shop_orders.paid` (whole dirhams):
CMI added to it (ADR 0018) and staff typed over it. It had no method, no date and no reference.
The atelier keeps real records in `payments` (centimes, method, date, external id, void with a
reason), and the dashboard's "Collected" reads `payments` only. So:

- web card money did not show on the dashboard;
- converting a web order (`convert_shop_order`, ADR 0002) told staff to type the money again in
  the atelier order, which counted it twice if done twice and never if forgotten;
- a card payment arriving after the conversion changed only `shop_orders.paid`.

## Options

1. **A separate `shop_payments` table, copied into `payments` on conversion.** Good: `payments`
   is untouched. Bad: two ledgers again; the dashboard still misses unconverted web money, and a
   payment arriving after conversion needs a second copy path.
2. **One ledger: a `payments` row belongs to a web order, an atelier order, or both.** Good: the
   dashboard counts web money the day it arrives; conversion only links rows, never copies them,
   so nothing is counted twice; a later card payment lands in the atelier order too. Bad: `order_id`
   becomes nullable, so every reader that joins on it has to be checked.
3. **Make every web order an atelier order at checkout.** Good: one kind of order. Bad: a big
   change to checkout and the admin lists, far beyond this decision.

## Decision

Option 2. Migration `20261225000001_web_payments_ledger.sql`:

- `payments.shop_order_id` (references `shop_orders`); `order_id` may be null; a row has at
  least one of the two. A web row is whole dirhams (`amount_c % 100 = 0`) until CON-210.
- `shop_orders.paid` stays, as the running total the shop pages read, but only the ledger moves
  it: a trigger on `payments` adds a new web row and takes back a voided one, in the same
  transaction. Staff lose the right to write `paid` and `payment_status` by hand: the payment
  status follows from `paid`, and the step moves forward to "deposit received" on its own.
- `record_shop_cmi_payment` writes the card payment as a row (method `cmi`, the CMI transaction
  id as `external_id`, kind `deposit` until the deposit is reached, then `balance`). If the web
  order is already an atelier order, the row carries that `order_id` too and the atelier order
  gets a `payment` event.
- `record_shop_payment(ref, method, amount_c, on, note)` is how staff record cash, transfer,
  cheque, terminal or cash on delivery on a web order (`payments.write`). After conversion it
  answers `converted`: the atelier order is where money is recorded from then on.
- `convert_shop_order` links the web order's rows to the new atelier order. Money that is in
  `paid` but not in any row (typed by hand before this ledger: method and date unknown) is
  never invented; it is put on the `created` event as `web_unrecorded_c`, and the screens ask
  staff to record only that part.
- `void_payment` writes its event only when the row has an atelier order; the trigger lowers
  the web order's `paid`.
- Backfill: card payments already recorded in `integration_events` become rows for web orders
  that are not yet converted. Converted orders are left alone, because staff may already have
  typed that money in the atelier order.

## Consequences

- The dashboard's "Collected" and "by method" include web money from the day it arrives.
- An atelier order made from a web order shows the web payments with their method and date.
- `shop_orders.paid` minus the web rows is "money before the ledger"; it only shrinks.
- A refund on a web order is still done on the atelier order (after conversion), as before.
- CON-210 (centimes) can later drop `shop_orders.paid` for a sum over the rows.

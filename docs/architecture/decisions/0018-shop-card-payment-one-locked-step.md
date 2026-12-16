# 0018. Web-shop card payments recorded in one locked step

- Status: Accepted
- Date: 2026-12-15
- Decided by: the owner (yes on 2026-12-15, audit decisions 1, 2 and 6)
- Linear: CON-192 (also closes the idea in CON-202)

## Context

CMI calls `/api/cmi/boutique` after a card payment on a web order (`shop_orders`). The route:

1. read `total, deposit, paid`;
2. checked `amount <= total - paid`, with `amount = Math.round(amountC / 100)`;
3. logged the event (the unique `(service, external_id)` on `integration_events` stopped a repeat);
4. wrote `paid = old paid + amount` as a fixed number, without checking the write's error;
5. answered `ACTION=POSTAUTH`, which tells CMI to take the money.

Two payments on the same order at the same moment (deposit and balance, or two tabs) both read the
same `paid`, and the second write erased the first, while CMI took both. A failed write still
took the money. An amount with centimes was rounded silently. The balance arriving on an order in
production moved it back to `deposit_paid`. No test covered the route (audit F01, F02, F14).

The atelier callback already does it right: `record_cmi_payment`
(`supabase/migrations/20261121000002_payment_links.sql`) locks the row and writes everything in
one transaction.

## Options

1. **Fix it in the route** (re-read after the write, retry on conflict). Good: no migration.
   Bad: still several round trips, still racy between them, still easy to get wrong next time.
2. **A database function, like `record_cmi_payment`.** Good: one transaction under a row lock;
   the same pattern the team already knows; testable with `test:db`. Bad: one more migration.
3. **Move web payments into the atelier `payments` table now.** Good: one ledger at once.
   Bad: much bigger (CON-52 and CON-210), and the race would stay open meanwhile.

## Decision

Option 2. `record_shop_cmi_payment(p_ref, p_amount_c, p_external_id)` (migration
`20261223000001_shop_cmi_payment.sql`), `security definer`, `search_path = ''`, execute for
`service_role` only. Under `select … for update` it:

- answers `already` for a CMI transaction id it has recorded (`ok = true`);
- refuses a cancelled order (`cancelled`), so the pre-authorisation is not captured;
- refuses an amount that is not whole dirhams, zero or negative (`bad_amount`);
- refuses more than `total - paid` (`over_left`, detail = what is left);
- writes the event and the new `paid`, then sets `payment_status` from the new total and moves
  `status` to `deposit_paid` only from `new` or `confirmed`.

The route answers `POSTAUTH` only on `recorded` or `already` (`lib/payments/shopPayment.ts`).
A refusal is logged in `integration_events`; any other error is logged with `console.error`
(Sentry) and refused, so no money is taken that the shop does not show.

`shop_cmi_short()` lists orders whose `paid` is below the card money recorded for them. The cron
calls it every run (it is one grouped query) and reports any to Sentry. `paid` above the card
total is normal: staff add cash or transfers by hand.

Amounts stay whole dirhams in `shop_orders`; CON-210 moves them to centimes.

## Consequences

- Concurrent payments add up; a repeat counts once; nothing over what is owed is taken. Proven in
  `tests/db/shop_cmi.test.ts` (10 tests, including 6 payments at once).
- A database outage now refuses card payments instead of taking unrecorded money. The client sees
  a failed payment and can retry; that is the safer side (AGENTS.md: data safety, then money).
- The old reasons `unknown_order` and `amount` in `integration_events` become `not_found`,
  `over_left`, `bad_amount`, `cancelled`. Nothing in the code read them.
- Next: CON-52 copies these payments into the atelier ledger; CON-210 moves the shop to centimes.
- To undo: drop the two functions and restore the old route from git. No data changes.

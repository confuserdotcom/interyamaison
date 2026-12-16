# 0022. Web orders keep their money in centimes, like the atelier

- Status: Accepted
- Date: 2026-12-16
- Decided by: the owner (yes on 2026-12-15, audit decision 6 "one money unit everywhere")
- Linear: CON-210 (audit finding F05, follows ADR 0018 and ADR 0020)

## Context

`shop_orders` stores `subtotal`, `delivery`, `total`, `deposit` and `paid` as whole dirhams
(`integer`). Everything else that holds money (`orders`, `payments`, `payment_links`) uses whole
centimes (`bigint`, columns ending in `_c`). Every place where the two meet converts by hand:
`× 100` in `convert_shop_order`, `shop_cmi_short`, `shop_unrecorded_c` and the order page, and
`/ 100` in the CMI callback and the ledger trigger. Today shop prices are rounded to 10 dirhams,
so nothing is lost, but an amount with centimes (VAT, a fee, a percentage promotion) would be
rounded without anyone seeing it.

## Options

1. **Leave dirhams, add a check that refuses centimes.** Good: nothing moves. Bad: two units stay,
   and every new reader must remember which is which.
2. **Change the five columns' type and unit in place.** Good: one step. Bad: the site deployed
   before the migration and the site deployed after it read the same column in two units; during a
   deploy, or after a rollback, an amount is off by a factor of 100. Not acceptable for money.
3. **Expand, then contract.** Add `subtotal_c`, `delivery_c`, `total_c`, `deposit_c`, `paid_c`
   (`bigint`), fill them from the old columns × 100, keep the two in step with a trigger while
   both exist, move every reader and writer to the new columns, and drop the old columns in a
   later migration once no deployed code reads them.

## Decision

Option 3.

- Migration `20261226000001_shop_orders_centimes.sql` adds the five `_c` columns, fills them,
  makes them `not null`, and adds the trigger `shop_orders_money_sync`. On insert or update it
  copies whichever side was written to the other: a write to `total_c` sets `total`, a write to
  `total` (code deployed before this change) sets `total_c`. Writing both with values that
  disagree is refused.
- Every database function that reads or writes these amounts now uses the `_c` columns:
  `record_shop_cmi_payment`, `record_shop_payment`, `payments_shop_paid`, `shop_after_payment`,
  `shop_cmi_short`, `shop_unrecorded_c`, `convert_shop_order`. `promotion_results` returns
  centimes (`sales_c`, `discount_c`).
- The site reads and writes only the `_c` columns. The shop's cart and pricing (`priceFor`,
  `totals`) still work in whole dirhams; the one conversion between the two is in
  `lib/shop/orderMoney.ts`, and the admin shows amounts with `formatMAD` (centimes).
- While both units exist, a web order's amounts stay whole dirhams: the old `integer` columns
  cannot hold centimes, and code from before this change may still be running. The checks that
  refuse centimes (`p_amount_c % 100`, `payments_shop_whole_dirhams`) stay until the contract
  step.

## Contract step (CON-228)

Once this change has been live for a full deploy cycle: drop the old five columns and the
trigger, and lift the whole-dirham checks. Only then can a web order hold centimes.

Done in `20261227000001_shop_orders_drop_dirhams.sql`: the five dirham columns,
`shop_orders_money_sync` and `shop_money_pick` are gone; `deposit_c` and `paid_c` default to 0
(the trigger used to fill them); `record_shop_cmi_payment` and `record_shop_payment` take any
positive amount in centimes, and `payments_shop_whole_dirhams` is dropped. A deployment older
than #272 (CON-210) cannot run against a database with this migration: a rollback past it needs
the columns back first.

## Consequences

- One unit in every table that holds money; the `× 100` and `/ 100` between tables are gone.
- During the expand period an old and a new deployment can run side by side safely.
- Remote databases need the migration applied before the code that reads `_c` is deployed
  (`docs/runbooks/db.md`); that needs the owner's yes each time.

# 0008. Price history: every published rate set is kept, and one click restores an old one

- Status: **Accepted** on 2026-12-09 (the owner asked for the best engineering and business choice on each open point; option 1, the rounding refinement and the anti-fog rule below are that choice). The migration may be written and tested locally; applying it to the demo or live database still needs a yes.
- Date: 2026-12-09
- Decided by: the owner (a data-model change and a change to how prices are edited and stored; both are on the "ask first" list)
- Linear: CON-78 (price editor)

## Context

- The made-to-measure rates live in one JSON field, `shop_settings.data.rates`, in a table that holds a single row. Saving overwrites the previous rates. The only trace is the Journal line that `log_activity` writes on each update, which says that something changed, not what.
- The owner approved the price editor design on 2026-12-09 (CON-72, revision 2). It promises: "Saving shows what changes; one click restores the previous prices", and "each publish writes a Journal entry".
- Restoring needs the old rates, so every published set has to be kept, with who published it and when.
- Prices and money are second on the list of what wins a conflict (`AGENTS.md`), so the history must be hard to damage: nobody edits or deletes a past set.

## Options

1. **A new append-only table `shop_rate_sets`, written together with the settings in one database function.** Good: the whole history is queryable, nothing can be lost by a half-finished save, restore is "publish this old set again". Bad: a new table and a function.
2. **A `previous_rates` column on `shop_settings`.** Good: no new table. Bad: keeps one step only; a second mistake loses the good prices.
3. **Rely on the Journal (`activity`) rows.** Good: nothing new. Bad: the Journal holds a diff we did not design for restoring, and it is a log, not data the shop depends on.

## Decision

Option 1.

### The table

`public.shop_rate_sets`, append-only:

| column | meaning |
|---|---|
| `id uuid` | primary key |
| `created_at timestamptz` | when it was published |
| `created_by uuid` | who published it (`auth.uid()`) |
| `rates jsonb` | the full set of rates, as `Rates` (`lib/shop/pricing.ts`) |
| `note text` | optional, up to 200 characters: why ("Hausse de 5 % sur les miroirs") |
| `restored_from uuid` | set when this publish was a restore of an older set |
| `shop_version integer` | `shop_settings.version` after this publish, so a set can be matched to the settings row |

- The first row is the rates that are live when the migration runs, so there is something to restore from on day one. When the owner never saved rates (the site runs on `DEFAULT_RATES`, which live in code), there is no first row; the first publish's "Annuler" still puts the defaults back.
- Row-level security: owner and manager (`catalogue.write`) can read; rows are written only by the trigger on `shop_settings`. **Nobody can update or delete**, not even the service key (a `before update or delete` trigger). One exception: when an account is removed, the database's own `on delete set null` clears `created_by`; a hand-made update cannot. This ships with `npm run test:db` tests.

### The one write path

A database function `publish_shop_rates(p_rates jsonb, p_expected_version integer, p_note text, p_restored_from uuid)`, which in one transaction:

1. refuses when `shop_settings.version` is not `p_expected_version` (someone else published since the page was opened);
2. writes `p_rates` into `shop_settings.data` (the existing `log_activity` trigger writes the Journal entry);
3. inserts the `shop_rate_sets` row.

Both happen or neither does. The server action calls it after the checks below and does not write `shop_settings.data.rates` any other way.

### The checks around a publish

- Only a role with `catalogue.write` can publish (`requireCan`). Owner and manager always have finished the second sign-in step (`aal2`, `lib/auth/access.ts`).
- The rates are checked by `parseRates` (CON-77): every key present, a number, zero or more. A bad set is refused whole.
- The rules the owner approved, in `lib/shop/rateEdit.ts`, with unit tests:
  1. a new rate is rounded to the nearest 10 MAD, and to the nearest 5 MAD when it is under 100 (a step of 10 on 45 DH/m² would be an 11 % move on a +3 % change). A paid rate never rounds down to zero;
  2. a percentage change multiplies only the family's MAD rates (glass, frame, LED, minimum, and the other per-m², per-metre and per-piece rates). Percentage surcharges, size multipliers and the estimate range are not changed.
- The before-and-after examples shown beside the fields and in the confirm dialog are priced by `priceFor` on the server, never by a formula in the form.
- Quotes and orders already sent keep their price: an order copies its prices when it is placed (ADR 0006), and a sent quote is not re-priced.

### Restore

"Restore" in Historique publishes an old set as a new row (`restored_from` points at it). The history never rewinds, so a restore can itself be undone.

## Consequences

- Easier: a wrong percentage is one click to undo. The Journal and the history agree, because both come from the same transaction.
- Easier: CON-80 (Promotions) is not affected. A promotion is a separate table and still goes through `priceFor`.
- Harder: one more table to keep in step when `Rates` grows. The sets are stored whole, so an old set may lack a rate added later. Restoring reads it through the same merge-over-defaults the shop already uses, and `parseRates` runs on a restore as on any publish; a set that no longer passes is refused with a clear message, not half-applied.
- Cost: each publish stores about 1 KB. Negligible.
- Undo (of this decision): drop `publish_shop_rates` and `shop_rate_sets`; settings keep working as today, without history.
- The migration (`supabase/migrations/…_shop_rate_sets.sql`) is applied to the demo and live databases only with the owner's yes, as the rules say. Until then the editor can be built and tested against the local database.

## Decided points

- **Rounding.** The owner approved "nearest 10 MAD". It is applied to each changed **rate**. Rates under 100 MAD round to the nearest 5, so a small rate does not jump by 10 % or more. Reason: the shop is better served by a change that matches what was asked than by a tidy number that is wrong by a tenth.
- **Anti-fog** (650 DH/m²) is a MAD rate of mirrors and moves with a mirror change. It is priced per m² on the same glass, so it should follow the glass, not drift from it.

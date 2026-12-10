# CON-73: Deliveries page redesign (2026-12-10)

- `/admin/deliveries` is now in the admin kit: `PageHeader`, `chipLook` filters ("Qui livre"), Astryx `Badge` for each delivery's status, `EmptyState`, and grouped lists in cards instead of the old board columns.
- Order, most urgent first: late, today, ready with no delivery yet ("Prêtes, à livrer"), tomorrow, this week, later, date to set, with a courier, delivered in the last 7 days. Before, the ready orders came first and the late ones second.
- e2e `scripts/e2e/deliveries.mjs`: the page body is `[role=main]`, not `main`. With `main` the touch-target check found no element and checked nothing (see CON-115). The threshold is now 44 px on phone and 32 px from 768 px up, matching the kit (36 px from md) and `catalogue.mjs`. The selectors are `[data-plan-delivery]` and `[data-qui-chips]`; the old ones were `a.btn` and `.chips`.
- Checked: `deliveries.mjs` at 1440×900 and 390×844 against a local build and local Supabase, both ALL PASSED. tsc and eslint are clean.
- Next: Production (filters, compact rows), Invoices (filterable table with totals), Agenda (add, jump to a date). One PR each.

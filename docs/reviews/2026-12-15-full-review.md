# Full repo review — code & UI/UX — 2026-12-15

Reviewed at `main` @ `9bc2f55` (fix studio: front-lit mirror at night lights the room).
Method: full read of the API layer, RLS migrations, shop/pricing pipeline, admin pages,
public CSS, component layer; `npm run check` run twice (green); eslint run directly;
targeted greps for type suppression, TODO/FIXME, unbounded queries, and touch targets.

Verified state at review time: **145 test files, 1525 tests passing (100%)**, lint 0 errors /
3 warnings, all 24 room sets within the 5 MB budget, room manifest sound.

---

## Overall

This is a well-run codebase. The house rules are real, not aspirational: RLS on every
table, zod at every boundary, generated caps, budget-enforced 3D room sets, e2e at both
390×844 and 1440×900, and a hand-over-file discipline that keeps PRs from conflicting.
The findings below are refinements, not rescue work.

### Strengths worth keeping

- **Zero type suppression.** No `as any`, no `@ts-ignore`, no `eslint-disable` anywhere in
  source. Very rare discipline; please keep it.
- **Defense-in-depth security.** RLS policies on every table, role/cap checks enforced in
  RPCs via `check_can()`, plus per-table grants tightened on top. Secrets are out of the
  repo and guarded by `scripts/check-client-secrets.mjs`.
- **Testing.** 1525 unit tests green; e2e scripts cover both viewports for every public
  journey; the room budget gate makes 3D regressions impossible to merge silently.
- **Public-site accessibility.** `app/galerie.css` consistently enforces ≥44 px touch
  targets (`.np-swatch` 44×44, `.np-more summary` min-height 44px, buttons/inputs),
  `:focus-visible` outlines, and proper `role="radiogroup"` semantics. The neon picker is
  a model of how the rest of the site does a11y.
- **Caching done right.** Shop queries go through `unstable_cache` with sensible
  revalidate windows; most admin lists use `.limit(CAP)`.
- **No TODO/FIXME debt** in production code.

---

## Findings

### High

**H1 — Payment callback is not atomic (money race).**
`app/api/cmi/boutique/route.ts` reads the order (`select … maybeSingle`), validates
`amount > o.total - o.paid`, then writes `paid = o.paid + amount` as an absolute value.
Duplicate CMI retries are handled well (unique `external_id` on `integration_events`,
23505 → capture), but two *distinct* transactions landing concurrently — or a deposit and
a balance callback overlapping — will read the same `paid`, and the second update
overwrites the first. One payment silently vanishes from the order.

Fix: move the money into Postgres, where it is race-free:

```sql
create function record_shop_payment(p_ref text, p_amount bigint)
returns table (paid bigint, total bigint, status text) …
update shop_orders set
  paid = paid + p_amount,
  payment_status = case when paid >= total then 'paid' else 'deposit_paid' end
where ref = p_ref and paid + p_amount <= total
returning paid, total;
```

The overpayment guard lives in the `where` clause, so concurrent writers serialize
correctly and an overpayment is rejected by the database rather than by a stale read.
This also fixes the sibling issue **M4** (below). Effort: small (one migration + route
change + one db test). Per house rules, changing a payment flow needs an owner yes and an
ADR — but this is the only *correctness* item in the whole review; I'd do it first.

### Medium

**M1 — Price math lives outside `pricing.ts` (house-rule breach).**
`lib/shop/order.ts` `totals()` (≈line 129) computes the deposit itself:
`Math.round((total * s.depositPct) / 10) * 10`. The AGENTS.md house rule says
`lib/shop/pricing.ts` is *the only price function*. Worse, this rounding contradicts the
shop-wide convention in `roundPrice` ("prices end in 0 or 90"): a deposit can end in any
multiple of 10 (e.g. 470 DH) while every displayed product price ends in 0/90 — a visible
inconsistency on the invoice/checkout. Even if the deposit rule is intentional, it should
move into `pricing.ts` (e.g. an exported `roundDeposit()`) so the convention is enforced
in one place and the house rule stays true. `app/api/cmi/boutique/route.ts`'s
`Math.round(amountC / 100)` cent→dirham conversion is fine and correctly commented.
Effort: small.

**M2 — N+1 query patterns in admin routes.**
`app/admin/(app)/requests/actions.ts` ≈line 124 does a per-row `.maybeSingle()` inside a
loop; similar sequential-await loops exist in the invoices export, settings/demo, and
photo-upload paths. Each round trip to Supabase costs tens of ms, so a 200-row action
costs seconds of wall time for the person running the atelier. Fix: batch with `.in()`
plus a client-side map, or one RPC per action that does the join server-side. Effort:
small–medium, mechanical.

**M3 — Unbounded fetches.**
A few admin pages select without `.limit()`: `gallery_photos` on the orders detail page,
`profiles` on deliveries, and the clients list. Tables that grow forever (photos, audit
rows) will quietly slow those pages. Adopt the existing `.limit(CAP)` convention
everywhere, and add a check to the db tests that fails on a `select` without limit in
admin pages if that's cheap. Effort: small.

**M4 — CMI route swallows update failure.**
In `app/api/cmi/boutique/route.ts` the `integration_events` insert is logged *before* the
`shop_orders` update, and if the update then fails the route still returns
`CMI_ANSWER.capture` — CMI believes it's paid, the shop doesn't record it. No alerting
path. Fixing H1 with an RPC fixes this too; failing loudly (log + refuse or ack-with-flag)
is the minimum. Effort: included in H1.

**M5 — Non-null-assertion debt in admin pages (~100+ `!`).**
Concentrated on Supabase row fields (`app/admin/(app)/page.tsx` alone has ~20). Each `!`
is a promise that a column is non-null; when the schema drifts, this is where runtime
crashes live. The root cause is that DB types are hand-maintained and looser than the
domain model. Fix: generate types from the live schema (`supabase gen types
typescript --project-id … --schema public > lib/supabase/database.types.ts`) and wire
them into the client generics, then delete `!` as the generated types prove each field.
This is a multi-PR cleanup but pays for itself in eliminated crash classes. Effort:
medium, incremental.

### Low

**L1 — Loading/error boundaries are inconsistent.**
Public: only the segment-level `app/[lang]/error.tsx`; no per-route `loading.tsx` —
on a slow network the catalogue/studio give no skeleton (AGENTS.md explicitly lists
"the slow network"). Admin: 8 routes have `loading.tsx` (clients, commandes, orders,
produits, quotes, requests, settings, stock); deliveries, invoices, after-sales and the
rest don't. A missing skeleton isn't a bug, but inconsistent perceived performance
between admin sections feels like bugs to staff. Effort: small, copy the existing pattern.

**L2 — Inline fr/en ternaries in Header/Footer.**
Central dictionaries exist (`lib/pages.ts`, `lib/shop/copy.ts`), but Header/Footer use
inline `lang === "fr" ? … : …`. Every new string added inline is one more place fr and en
can drift (a real risk given the house rule "text comes in fr and en"). Fold these into
the dictionaries so the bilingual contract has one enforcement point. Effort: small.

**L3 — Three lint warnings, all the same shape.**
`_old` (`lib/design/document.ts:66`), `_min` (`lib/shop/rates.test.ts:52`), `reachable`
(`scripts/rooms/check-manifest.mjs:51`) — unused vars that are `_`-prefixed by convention.
Rather than deleting them (they document intent), teach eslint that the underscore means
"intentionally unused": `varsIgnorePattern: "^_"` + `argsIgnorePattern: "^_"` in the
flat config. Then warnings stay at zero and the convention is enforced. Effort: trivial.

**L4 — Untracked scratch files.**
`blender/`, `docs/blender/`, `run.log`, `scratch-con130/` are untracked. Per "leave the
place cleaner than you found it": either gitignore what's meant to stay local
(`run.log`, `scratch-*`) or commit/move what's meant to be shared (`docs/blender/`?).
Effort: trivial.

**L5 — CMI cent→dirham rounding assumption.**
`Math.round(r.amountC / 100)` is safe while amounts are whole dirhams (comment says so),
but if a 50-centime amount ever arrives it rounds half-up silently. Given H1's fix puts
the guard in Postgres, consider rejecting amounts that aren't whole dirhams rather than
rounding — money shouldn't be rounded on the happy path. Effort: trivial, fold into H1.

---

## Suggested order of work

1. **H1 + M4 + L5** — one migration + one route change + one db test. Owner approval +
   ADR (payment flow). This is the only correctness/money item.
2. **M1** — move deposit math into `pricing.ts`; confirm with the owner whether the
   deposit should follow the 0/90 convention too.
3. **L3, L4, L2** — a half-hour cleanup PR: eslint underscore convention, gitignore,
   fold Header/Footer strings into dictionaries.
4. **M2, M3** — one perf PR for the N+1 loops and missing limits; easy to verify with
   the existing e2e orders-view script.
5. **L1** — fill in the missing admin `loading.tsx` files and a public skeleton for the
   catalogue; copy the existing pattern each time.
6. **M5** — background program: generate DB types, delete `!` file by file. Best done
   alongside ADR 0016 admin work since it touches the same pages.

Nothing here blocks shipping today; H1 is the only one I'd not let sit past the next
payment-affecting change.
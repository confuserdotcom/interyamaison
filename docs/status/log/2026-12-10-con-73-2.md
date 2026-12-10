# CON-73: Production page redesign (2026-12-10)

- `/admin/production` is now in the admin kit: `PageHeader`, a chip row (Tout, En retard, one per stage, each with its count), and one card list per stage with compact rows (one line on a computer: who, a progress bar with n/m steps, the promised date, the next move). This replaces the board columns.
- Late comes first: each stage is sorted by oldest promised date, and a late date shows as a red `Badge`. The new "En retard" chip (`?col=late`) lists every late order across the workshop, 50 a page.
- `?col=<stage>` still opens one stage, 50 a page with "Suivantes". `data-col`, `data-card`, `data-late`, `data-progress`, `data-board-move` and `data-board-more` are kept.
- e2e `scripts/e2e/production.mjs`: the page body is `:is(main, [role=main])`. The old `main` matched nothing in the admin, so the touch-target check was empty. The threshold is 44 px on phone and 32 px from 768 px up.
- Checked: `production.mjs` at 1440×900 and 390×844 against a local build and local Supabase, both ALL PASSED. The "En retard" filter showed 18 rows, with no sideways scroll at either size. tsc and eslint are clean.

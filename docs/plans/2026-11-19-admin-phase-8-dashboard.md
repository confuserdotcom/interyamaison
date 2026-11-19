# Admin phase 8: dashboard and analytics

Spec: `docs/specs/2026-11-18-admin-panel-design.md`, sections 15, 18 and 19. Split in two PRs.

## 8a: the manager's dashboard from our own data (built)

**Data** (migration `20261129000001_dashboard.sql`): one function, `dashboard(from, to)`,
security definer, manager only, days in Oujda's time zone (`Africa/Casablanca`). It returns
every figure as one JSON document, so the page and the CSV export read the same numbers:
- money: quotes sent (superseded left out), orders confirmed (cancelled left out), money
  received net of refunds and by payment method; and, whatever the period, cash still held
  by couriers and what open orders still owe;
- funnel: the requests that came in during the period (spam and duplicates left out), and how
  many were answered, quoted, ordered, delivered;
- speed: average first reply in hours and how many within 24 h, request to first quote, order
  to delivery, and the orders late today (due date gone by, not delivered);
- what sells: shape, size band (largest side), frame, glass, LED and options, counted in
  mirrors (item quantity × mirrors in a row), sold in the period's orders and asked for in its
  requests; private vs professional; Oujda vs other cities;
- sources: requests per form and how many became orders;
- staff: replies per person, requests followed, first replies and their average delay;
- stock: materials below minimum now; sales, material cost (reserved or used) and margin of
  the period's orders;
- series: requests, orders and money received per day (up to 31 days), week (up to 190) or
  month.
Refusals: `manager_only`, `bad_period` (reversed, missing, over ten years).

**Rules** (`lib/dashboard/`, pure, Vitest): the period (this week from Monday, this month,
this year, or two typed dates; anything broken falls back to this month with a message), the
period before (same length) for the "+12 %" under each money figure, labels, rates, and the
CSV (semicolons, a byte-order mark, comma decimals, dirhams, formulas defused) for French Excel.

**Screens**: `/admin/dashboard` (manager), linked from the home page. Money, over time (three
single-measure column charts with hover values and a table), funnel, speed with the late
orders, what sells, sources, staff, stock and margin. Every section has its own CSV link and
"Tout exporter" downloads all of them (`/admin/dashboard/export`). A note says when the demo
week is loaded, since its figures count.

**Tests**: `tests/db/dashboard.test.ts` (figures on a day of their own, manager only,
cancelled orders leave the money, buckets), `lib/dashboard/dashboard.test.ts`,
`scripts/e2e/dashboard.mjs` at 390 and 1440.

## 8b: site analytics (PostHog), switched off until its keys are in Vercel (built)

- PostHog (EU) on the public site **without cookies** (memory persistence, no stored id), so
  the privacy page's "no tracking cookies, no consent banner" stays true; the consent banner
  is needed only if cookies are ever turned on.
- Events: the existing click events (WhatsApp, call, email, configurator opened, idea in 3D,
  request sent) plus the configurator's own (shape chosen, size set, finish chosen, export).
- `lib/integrations/posthog.ts` with a fake for tests: the dashboard reads visits, sources
  (Google, Instagram, Facebook, direct, WhatsApp link) and the configurator steps through the
  PostHog API, so the funnel starts at "site visitors". Shown as "off" in Settings and hidden
  on the dashboard until `NEXT_PUBLIC_POSTHOG_KEY` and `POSTHOG_PERSONAL_KEY` are set.
- Privacy page: name PostHog as a processor, in French and English.

## Later

- Reviews (average rating, latest) once phase 11 brings reviews into the admin.
- Sentry error count on the dashboard once a Sentry API token is added.

# Admin performance baseline (before admin v2)

Measured 2026-11-26 on `feat/admin-v2` at f67c489 (no admin v2 code yet), production build
(`next build` + `next start`), local Supabase with test data (~450 orders, ~1,050 requests),
headless Chrome, cold cache per route, CPU slowed 4×, no network throttle. Logged in as the local
dev root (manager). Script: `scripts/e2e/admin-perf.mjs <base> <w> <h>` (needs
`scripts/db/dev-root.mjs` run first).

JS = sum of compressed bytes of `.js` resources on the page. LCP from `largest-contentful-paint`.

| Route | JS KB (files) | LCP 1440 | LCP 390 | TTFB 1440 |
|---|---|---|---|---|
| /admin | 140 (9) | 392 | 364 | 321 |
| /admin/dashboard | 140 (9) | 316 | 292 | 202 |
| /admin/orders | 140 (9) | 332 | 272 | 258 |
| /admin/requests | 140 (10) | 300 | 316 | 248 |
| /admin/quotes | 140 (9) | 220 | 284 | 169 |
| /admin/production | 141 (10) | 484 | 388 | 340 |
| /admin/deliveries | 141 (10) | 176 | 168 | 105 |
| /admin/stock | 162 (11) | 204 | 220 | 112 |
| /admin/clients | 140 (9) | 160 | 164 | 101 |
| /admin/commandes | 140 (9) | 156 | 236 | 98 |
| /admin/settings | 144 (11) | 168 | 164 | 106 |
| /admin/orders/[number] | 177 (12) | 316 | 232 | 233 |

Read: JS is mostly the shared framework chunk (~140 KB). TTFB dominates LCP: server rendering of
unpaged lists (production renders 273 cards; its TTFB is the highest).

## Budgets (D21, agreed in the plan)

- JS per list route ≤ 160 KB; per detail route ≤ 190 KB. Cmd+K palette and the import parser load
  on demand and don't count against first load.
- LCP (this setup) ≤ 600 ms for `/admin` and `/admin/orders` at both widths; no route over 800 ms.
- TTFB of any list ≤ 300 ms with paging on (D6).

Not measured here: real network (Fast 4G), real devices, the live Supabase region. A Fast 4G run is
added to the final perf note.

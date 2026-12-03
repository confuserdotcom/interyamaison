# Metrics

Numbers we have measured, and numbers we still need. A target is only set once there is a measured baseline. The dated reports with their method are in `../perf/`.

## Measured

From `../perf/2026-11-26-redesign.md`:
- Lighthouse 12, mobile preset, on a production build.
- Median of the runs.

| Page | First-load JS (gzip) | CSS (gzip) | Perf score | LCP | CLS | TBT |
|---|---|---|---|---|---|---|
| `/fr` | 184.8 KB | 18.9 KB | 0.98–0.99 | 1.66–1.80 s | 0 | 28–33 ms |
| `/fr/catalogue` | 188.4 KB | 20.0 KB | 0.98–0.99 | 1.76 s | 0 | 42–53 ms |
| `/fr/produit/…` | 248.7 KB | 20.0 KB | 0.99 | 1.67–1.79 s | 0 | 23–28 ms |

### Budgets already in force

| Budget | Limit | Where it is checked |
|---|---|---|
| First-load JS on `/fr` | 190 KB gzip | by hand, per `../perf/` method |
| CSS | 20 KB gzip | by hand |
| LCP, mobile | 2.0 s | by hand |
| CLS | 0.05 | by hand |
| Lighthouse performance | 0.90 | by hand |
| Room set, full plus probe | 5 MB | `scripts/rooms/budget.mjs`, in `npm run check` |
| Room set, lite | 1.5 MB | same |

## To measure first, no target yet

| Metric | Why it matters | How we plan to measure |
|---|---|---|
| Studio: time until the piece is visible | First impression of the 3D | Web Vitals plus a custom mark, from Vercel Speed Insights |
| Studio: frames per second per device tier | Smoothness on phones | Sampled in the studio, sent with analytics |
| Studio: how often it falls back to the flat view | WebGL failures in the field | Count of fallbacks |
| Studio to cart, studio to request | Does the studio sell? | PostHog events |
| Request to first reply time | Atelier speed | From the `requests` table |
| Quote to accepted | Commercial health | From `quotes` |
| Order to delivered | Production speed | From `orders` and `deliveries` |
| Sentry errors per week | Reliability | Sentry |

Once two weeks of numbers exist for a metric, write its baseline here with the date, and decide its target in a Linear issue.

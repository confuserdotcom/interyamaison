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
| Studio: time until the piece is visible | First impression of the 3D | `studio_perf` event, `ready_ms` (see below) |
| Studio: frames per second per device tier | Smoothness on phones | `studio_perf` event, `fps` and `slow` by `start_tier` |
| Studio: how often it falls back to the flat view | WebGL failures in the field | `studio_perf` event, share with `flat = true`, split by `flat_reason` |
| Studio to cart, studio to request | Does the studio sell? | PostHog events |
| Request to first reply time | Atelier speed | From the `requests` table |
| Quote to accepted | Commercial health | From `quotes` |
| Order to delivered | Production speed | From `orders` and `deliveries` |
| Sentry errors per week | Reliability | Sentry |

### The `studio_perf` event (CON-9)

The studio sends one `studio_perf` event to PostHog per visit, when the visitor leaves it: they close or hide the tab, or go to another page of the site. Nothing goes out while they are in the studio, and nothing goes out per frame. Code: `lib/analytics/studioPerf.ts` (what is sent, with tests) and `components/studio/fieldStats.ts` (when). It counts only when `NEXT_PUBLIC_POSTHOG_KEY` is set in Vercel. Without it, nothing is sent; in development the numbers are printed to the browser console as `[studio_perf]`.

| Field | Meaning |
|---|---|
| `ready_ms` | Time until the first 3D frame is drawn. It counts from the page starting to load when the visitor landed on the studio (`nav = load`), or from opening the studio when they came from another page (`nav = app`). Also a `studio:first-frame` performance mark. |
| `set_ms` | Time until the real furniture set is on screen (it loads after the first frame). Also a `studio:room-set` mark. Missing if they left before it showed. |
| `start_tier`, `tier` | The quality step the device started on (0 low, 1 middle, 2 high) and the step it ended on, after the frame-rate monitor moved it. |
| `fps`, `slow`, `frames` | Frame rate while the view was moving, the share of frames slower than 50 ms, and how many frames were counted. The studio only draws when something changes, so gaps of more than 250 ms (a still room) are left out. Frames drawn for the downloadable picture are left out too. |
| `flat`, `flat_reason` | Whether the flat drawing replaced the 3D view, and why: `no_webgl` (the device has none), `context_lost` (the graphics memory was taken back), `scene_error` (a bug, also sent to Sentry). |

Nothing personal is in it: no text, no sizes, no address, no device name. `scripts/e2e/studio-perf.mjs` checks the keys, in CI.

To verify a preview, open `/fr/creer`, choose a piece, and leave the studio after it renders. Confirm one `studio_perf` event in the preview analytics project and inspect its properties. Repeat with WebGL disabled and check for `flat_reason = no_webgl`.

Record the production collection start date after confirming the first event from the live release. CON-62 uses the following 14 days of production visits for the baselines. Exclude preview and local test traffic.

Once two weeks of numbers exist for a metric, write its baseline here with the date, and decide its target in a Linear issue.

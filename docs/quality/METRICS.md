# Metrics

Numbers we have measured, and numbers we still need. A target is only set once there is a measured baseline. The dated reports with their method are in `../perf/`. Photo resizing on first ask (300 to 400 ms extra, measured) and the warm-up that removes it: `../perf/2026-12-21-con-379.md`.

## Measured

Target device: our clients browse mostly on mid-range Samsung phones (Galaxy A series), some on iPhones (owner, 2026-12-20). Lighthouse's mobile preset (4× slower CPU, slow 4G) stands in for a Galaxy A15/A25.

From `../perf/2026-12-20-con-352.md` (method there; weight from `node scripts/perf/weight.mjs`):
- Lighthouse 12, mobile preset, on a production build.
- Three runs per page; the range is shown.

| Page | First-load JS (gzip) | CSS (gzip) | Perf score | LCP | CLS | TBT |
|---|---|---|---|---|---|---|
| `/fr` | 163 KB | 19.5 KB | 1.00 | 1.67–1.80 s | 0 | 24–41 ms |
| `/fr/catalogue` | 164 KB | 15.5 KB | 0.99 | 1.75–1.90 s | 0 | 24–31 ms |
| `/fr/produit/…` | 212 KB | 17.6 KB | 0.99 | 1.67–1.77 s | 0 | 21–31 ms |

The 2026-11-26 numbers are in `../perf/2026-11-26-redesign.md`; by 2026-12-20 the pages had grown past three budgets unnoticed (CON-352).

### Budgets already in force

| Budget | Limit | Where it is checked |
|---|---|---|
| First-load JS on `/fr` and `/fr/catalogue` | 190 KB gzip | `node scripts/perf/weight.mjs --budget` against a production build (CI gate: CON-10) |
| First-load JS on a product page | 249 KB gzip | same |
| CSS | 20 KB gzip | same; inlined styles count |
| LCP, mobile | 2.0 s | by hand |
| CLS | 0.05 | by hand |
| Lighthouse performance | 0.90 | by hand |
| Room set, full plus probe | 5 MB | `scripts/rooms/budget.mjs`, in `npm run check` |
| Room set, lite | 1.5 MB | same |

## Tests and CI (CON-103)

Measured on 2026-12-17. No target or threshold yet.

**Unit tests over `lib/`**, with `npm run test:coverage`: 83.9 % of lines (6225 of 7418), 76.1 % of branches (6181 of 8123), 278 files, 42 of them never run. This counts the unit tests only; the database tests (`npm run test:db`) and the browser tests run more code and are not in it.

The ten least-covered files of `lib/shop`, `lib/auth`, `lib/admin/permissions` and `lib/payments`:

| File | Lines | Branches |
|---|---|---|
| `lib/shop/data.ts` | 0 % (0/53) | 0 % (0/44) |
| `lib/shop/copy.ts` | 7.69 % (3/39) | 0 % (0/4) |
| `lib/auth/session.ts` | 11.11 % (3/27) | 0 % (0/22) |
| `lib/shop/order.ts` | 90.38 % (47/52) | 72.97 % (54/74) |
| `lib/admin/permissions/matrix.ts` | 92.85 % (13/14) | 80 % (8/10) |
| `lib/shop/images.ts` | 98.79 % (82/83) | 94.69 % (125/132) |
| `lib/shop/pricing.ts` | 99.26 % (135/136) | 91.57 % (174/190) |
| `lib/shop/storeOrder.ts` | 100 % (13/13) | 65.38 % (17/26) |
| `lib/shop/catalog.ts` | 100 % (26/26) | 71.42 % (15/21) |
| `lib/payments/cmi.ts` | 100 % (23/23) | 78.57 % (33/42) |

`data.ts` and `session.ts` talk to the database, and `copy.ts` is wording, so unit tests hardly touch them.

**CI**, with `node scripts/ci-times.mjs`:

| | Median | Slowest |
|---|---|---|
| `check` job | 24.4 min | 38.9 min |
| `database e2e` job | 36.3 min | 46.7 min |
| Runs that failed, then passed on a re-run of the same commit | 36 of 398 (9 %), 2026-12-04 to 2026-12-17 | |

Times are the green jobs of the last 50 finished runs. The re-run figure leaves out runs stopped by a newer push, and counts only failures somebody re-ran, so the real share can be higher.

## Nightly browser run (tier 3)

`.github/workflows/nightly.yml` writes each script's minutes and result to the run's summary. The first 14 nights go here (CON-102); a script green on all 14 is proposed for the pull request job.

| Night | Passed | Failed or timed out | Minutes |
|---|---|---|---|
| 2026-12-10, trial on PR #180 | 22 / 29 | lights, studio, people, export, wall-size, custom (runner setup, fixed in #180); budget (CON-114) | 47.1 |

## To measure first, no target yet

| Metric | Why it matters | How we plan to measure |
|---|---|---|
| Studio: time until the piece is visible | First impression of the 3D | `studio_perf` event, `ready_ms` (see below) |
| Studio: frames per second per device tier | Smoothness on phones | `studio_perf` event, `fps` and `slow` by `start_tier` |
| Studio: how often it falls back to the flat view | WebGL failures in the field | `studio_perf` event, share with `flat = true`, split by `flat_reason` |
| Studio to cart, studio to request | Does the studio sell? | PostHog events |
| Favourites saved, removed, list opened | Do visitors come back to a short list? (CON-389) | PostHog `favourite_add`, `favourite_remove` (slug), `favourites_open` (count) |
| Catalogue to product, product to "order now", WhatsApp taps, one-page visits | Does the shop's design sell? (redesign proof) | PostHog `$pageview`, `buy_now`, `add_to_cart`, `whatsapp_click`; `scripts/quality/proof-numbers.mjs`, `redesign-proof.md` (CON-376) |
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

Every event the site sends also carries `env`: `production`, `preview` or `development` (from `NEXT_PUBLIC_VERCEL_ENV`), or `local` off Vercel. `studio_perf` has no address in it, so `env` is the only way to keep preview and test visits out of the production numbers. Filter on `env = 'production'` everywhere below.

Record the production collection start date after confirming the first event from the live release. CON-62 uses the following 14 days of production visits for the baselines. Exclude preview and local test traffic.

Once two weeks of numbers exist for a metric, write its baseline here with the date, and decide its target in a Linear issue.

### Studio first load in the lab (CON-355)

This is a first visit to the studio on an emulated mid-range phone: 390×844 with touch, CPU slowed 4×, 150 ms latency, 1.6 Mbit/s. Measured with `node scripts/perf/studio-load.mjs <url> --tier <n>` on a production build. The full report is `docs/perf/2026-12-20-con-355.md`.

| Phone (start step) | First frame | Furniture shown | Bytes until the furniture |
|---|---|---|---|
| Galaxy A25 class (1), before | 8.8 s | 37.1 s | 6.7 MB |
| Galaxy A25 class (1), after | 9.3 s | 21.3 s | 3.4 MB |
| Galaxy A15 class (0), before | 8.8 s | 23.1 s | 3.9 MB |
| Galaxy A15 class (0), after | 8.8 s | 20.9 s | 3.2 MB |

The field numbers below (`ready_ms`, `set_ms`) are the ones that count. These lab numbers say whether a change moved things.

### Studio baselines (CON-62)

**Status: measured on 2026-12-22. Too few visits for any baseline yet.** The queries below ran on 2026-12-22 (PostHog EU, project 272440, `env = 'production'`). The first `studio_perf` event arrived on 2026-12-10, so `START` is `2026-12-10` and the full window ends on 2026-12-24. This run covers 2026-12-10 15:33 to 2026-12-22 13:20 UTC: 30 studio visits from 25 visitors, 27 in Morocco and 3 in France. At about 2.5 visits a day, the two days left in the window cannot bring any group to 30 visits, so the result below would be the same.

The start is the day of the first `studio_perf` event with `env = 'production'`. Events from before the release that adds `env` have no `env` and do not count.

| Metric | Group | Visits | Median | 75th percentile | Target |
|---|---|---|---|---|---|
| `ready_ms` | all | 29 | too few visits | too few visits | none yet: too few visits |
| `ready_ms` | `start_tier` 0 / 1 / 2 | 15 / 7 / 7 | too few visits | too few visits | none yet: too few visits |
| `ready_ms` | `nav` load / app | 24 / 5 | too few visits | too few visits | none yet: too few visits |
| `set_ms` | all | 22 | too few visits | too few visits | none yet: too few visits |
| `fps` | `start_tier` 0 / 1 / 2 | 6 / 6 / 1, and 17 more under 30 frames | too few visits | too few visits | none yet: too few visits |
| `slow` | `start_tier` 0 / 1 / 2 | 6 / 6 / 1, and 17 more under 30 frames | too few visits | too few visits | none yet: too few visits |

| Flat drawing | Visits | Share of all studio visits | Target |
|---|---|---|---|
| any reason | 0 | 0 of 30 | none of its own: the sum of the three below |
| `no_webgl` | 0 | 0 of 30 | none (depends on the visitor's device, see the rules) |
| `context_lost` | 0 | 0 of 30 | the baseline share, once there are enough visits; 0 so far |
| `scene_error` | 0 | 0 of 30 | zero: each one is a bug, also in Sentry |

For reference only, **not baselines**: the groups are too small, and one visit moves them. All visits: `ready_ms` median 2029 ms, 75th percentile 3274 ms. `set_ms` median 3181 ms, 75th percentile 5384 ms. `nav = app`: `ready_ms` median 707 ms. Visits with 30 frames or more: `fps` median 47.9, 25th percentile 35.2; `slow` median 0.03. These field times are well below the lab's emulated slow phone (CON-355, 8.8 s to the first frame): the lab setup is harsher than these visitors' phones and network.

Next: CON-417 runs the same queries again once every group has 30 visits, and only then sets the targets. Until then no studio speed target is enforced. The lab run above (CON-355) is the guard against regressions.

Rules, decided before seeing the numbers so the numbers cannot bend them:
- A group with fewer than 30 visits gets "too few visits" instead of a number.
- `fps` and `slow` count only visits with `frames` of 30 or more. Fewer frames is a visitor who barely moved the view, and one stutter would swing the share. Also write how many visits had fewer.
- `ready_ms` with `nav = load` includes the page download, so it is slower than `nav = app` by design. Never compare the two.
- Target for a time: the 75th percentile, rounded up to the next 250 ms, as the line not to cross. A worse result is a regression to look at, not a failure of the release.
- `no_webgl` gets no target. It depends on the visitor's device, not on us. Watch it only so we know how many people see the flat drawing.
- `scene_error` targets zero. Each one is a bug, and it is also in Sentry.
- `context_lost`: the target is the baseline share. If it rises, the room sets have grown too heavy for phones.

Queries: PostHog, SQL editor (HogQL). Replace `START` with the start date, for example `2026-12-21`.

Time to the first frame, by quality step. For the split by `nav`, put `properties.nav` in place of `properties.start_tier`. For all visits, drop the grouping. For `set_ms`, put it in place of `ready_ms`.

```sql
SELECT properties.start_tier AS grp,
       count() AS visits,
       round(quantile(0.5)(toFloat(properties.ready_ms))) AS median_ms,
       round(quantile(0.75)(toFloat(properties.ready_ms))) AS p75_ms
FROM events
WHERE event = 'studio_perf' AND properties.env = 'production'
  AND timestamp >= toDateTime('START') AND timestamp < toDateTime('START') + INTERVAL 14 DAY
  AND properties.ready_ms IS NOT NULL
GROUP BY grp ORDER BY grp
```

Frame rate and slow frames, by quality step:

```sql
SELECT properties.start_tier AS grp,
       countIf(toFloat(properties.frames) >= 30) AS visits,
       countIf(toFloat(properties.frames) < 30) AS too_few_frames,
       round(quantileIf(0.5)(toFloat(properties.fps), toFloat(properties.frames) >= 30), 1) AS median_fps,
       round(quantileIf(0.25)(toFloat(properties.fps), toFloat(properties.frames) >= 30), 1) AS p25_fps,
       round(quantileIf(0.5)(toFloat(properties.slow), toFloat(properties.frames) >= 30), 2) AS median_slow,
       round(quantileIf(0.75)(toFloat(properties.slow), toFloat(properties.frames) >= 30), 2) AS p75_slow
FROM events
WHERE event = 'studio_perf' AND properties.env = 'production'
  AND timestamp >= toDateTime('START') AND timestamp < toDateTime('START') + INTERVAL 14 DAY
GROUP BY grp ORDER BY grp
```

For frame rate, higher is better, so its line not to cross is the 25th percentile (`p25_fps`), rounded down to a whole number.

Flat drawing, by reason (the share is of all studio visits in the window):

```sql
SELECT coalesce(toString(properties.flat_reason), '3d') AS reason,
       count() AS visits,
       round(count() / sum(count()) OVER (), 4) AS share
FROM events
WHERE event = 'studio_perf' AND properties.env = 'production'
  AND timestamp >= toDateTime('START') AND timestamp < toDateTime('START') + INTERVAL 14 DAY
GROUP BY reason ORDER BY visits DESC
```

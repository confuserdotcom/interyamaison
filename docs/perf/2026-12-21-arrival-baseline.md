# Arrival baseline, live site, 2026-12-21 (CON-363)

`node scripts/perf/arrival.mjs --base https://interyamaison.vercel.app`, main at the time (CON-356 merged, before CON-371). Times are in ms from the click. "Slow" means a 4× slower CPU on 4G (150 ms, 9 Mbps).

| Size | Mode | Route | URL | Fade over | Photo | Cards | Title | Label | CLS | Steps |
|---|---|---|---|---|---|---|---|---|---|---|
| 1440 | fast | atelier → catalogue | 73 | 447 | 691 | 1372 | 1230 | 2415 | 0 | 5 |
| 1440 | fast | home → miroirs | 201 | 561 | 562 | 1598 | 1417 | 2621 | 0 | 4 |
| 1440 | fast | catalogue → product | 210 | 525 | 525 | n/a | 1435 | 2617 | 0 | 3 |
| 1440 | slow | atelier → catalogue | 428 | 789 | 790 | 1799 | 1623 | 2806 | 0 | 4 |
| 1440 | slow | home → miroirs | 880 | 1226 | 1327 | 1316 | 1316 | 1316 | 0 | 2 |
| 1440 | slow | catalogue → product | 530 | 916 | 918 | n/a | 1755 | 2969 | 0 | 3 |
| 390 | fast | atelier → catalogue | 177 | 538 | 538 | 1471 | 1397 | 2590 | 0 | 4 |
| 390 | fast | home → miroirs | 179 | 558 | 558 | 1408 | 1350 | 2525 | 0 | 3 |
| 390 | fast | catalogue → product | 94 | 419 | 420 | n/a | 1229 | 2466 | 0 | 3 |
| 390 | slow | atelier → catalogue | 746 | 1205 | 1207 | 2116 | 2029 | 3189 | 0 | 4 |
| 390 | slow | home → miroirs | 378 | 671 | 736 | 736 | 736 | 736 | 0 | 2 |
| 390 | slow | catalogue → product | 204 | 547 | 547 | n/a | 1455 | 2698 | 0 | 3 |

## What it says

- **No layout shift anywhere.**
- **The photo is mostly ready when the fade ends.** It was ready in 10 of 12 runs. In the other two (atelier → catalogue at 1440 fast, +244 ms; home → miroirs, about +100 ms) it snaps in after the fade, which is the arrival the owner calls "not smooth".
- **The heading and the label come late.** The title finishes its rise about 0.8–0.9 s after the fade, and the label and neon line about 2 s after. That spreads the arrival over 3–5 visual steps and 2.4–3.2 s. CON-367 (one entrance with the fade) targets it.
- **Product cards finish 0.8–1 s after the fade** (their clip reveal). CON-365 (colour placeholders) and CON-367 target it.
- **"Home → miroirs, slow" settles everything at once (2 steps).** Under the slow CPU, the reveal animations are already over when the fade ends. Read that row as an exception, not a target.

Target (project "Smooth arrivals"): at most 2 visual steps, and every part final within 150 ms of the fade end (300 ms with the slow CPU).

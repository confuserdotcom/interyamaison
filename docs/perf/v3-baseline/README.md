# Visualizer v3 baseline (2026-11-26)

Today's code-built rooms, before any v3 realism work. Screenshots: `node scripts/e2e/studio.mjs <url> 1440 900 docs/perf/v3-baseline` (and 390 844).

Per-frame cost, every pass counted (shadows, reflection, glow), from `npm run e2e:budget`, desktop Chrome on Apple silicon:

| room | tier 0 calls | tier 1 calls | tier 2 calls | triangles |
|---|---|---|---|---|
| living | 99 | 116 | 116 | 44k |
| hall | 100 | 117 | 117 | 31k |
| bath | 95 | 112 | 112 | 35k |
| bedroom | 104 | 121 | 121 | 43k |
| office | 100 | 117 | 117 | 32k |
| salon | 108 | 125 | 125 | 36k |
| shop | 83 | 100 | 100 | 20k |

Against the v3 budgets (lib/quality.ts: 80 / 120 / 150 calls), tier 0 is over in every room and tier 1 in bedroom and salon.
Triangles are far under budget: the cost is in the number of separate meshes (one per box), which the baked, merged GLB sets of P3 remove.

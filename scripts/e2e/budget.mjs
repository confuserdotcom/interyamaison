// Holds every room to its quality step's per-frame budget (lib/quality.ts: maxTris, maxCalls).
// Headless Chrome draws on a software GPU, so frame rates mean nothing here; what a frame
// costs (draw calls and triangles over every pass: shadows, reflection, glow) does not change.
// The frame held to the budget is one drawn while the camera moves (a zoom), the frames that make
// the view smooth or not: the median of seven, so a one-off rebuild frame does not decide it.
// The view draws only on change, so a still room costs nothing per second;
// its one-off frames (the set fading in, the contact shadow and reflections rebuilt) are printed
// in the table as "still", not held to the per-frame budget.
// Needs Google Chrome and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/budget.mjs http://localhost:3112          (every quality step)
//   node scripts/e2e/budget.mjs http://localhost:3112 0 2      (only steps 0 and 2)
// CI runs the three steps side by side (scripts/e2e/lanes.mjs): what is measured is a count of
// draw calls and triangles, not a time, so sharing the machine does not change it.
import { checker, open, sleep } from "./browser.mjs";

const [base, ...only] = process.argv.slice(2);
const tiers = only.length ? only.map(Number) : [0, 1, 2];
if (tiers.some((t) => ![0, 1, 2].includes(t))) throw new Error(`quality steps are 0, 1 and 2, not ${only.join(" ")}`);
const rooms = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"];
const BUDGET = [
  { tris: 120_000, calls: 80 },
  { tris: 300_000, calls: 120 },
  { tris: 600_000, calls: 150 },
];
const { check, done } = checker();
const b = await open(1440, 900);
const rows = [];

for (const tier of tiers) {
  // pinned before any page script runs (the page tidies its link, so a query string would not last)
  const { identifier } = await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__studioTier = ${tier};` });
  for (const room of rooms) {
    await b.go(`${base}/fr/configurateur?r=${room}&fresh=1`);
    for (let i = 0; i < 40 && !(await b.ev(`typeof window.__studioCost === "function"`)); i++) await sleep(250);
    await sleep(2500);
    // a still frame: the camera has stopped, the shadow map and the mirror's reflection are redrawn
    await b.wheel(1, 300, 450);
    await sleep(1500);
    const still = await b.ev(`window.__studioCost && window.__studioCost()`);
    // moving frames: zoom in on the left wall in steps (clear of the mirror, so nothing is picked
    // up), one frame read after each. On a slow software GPU (CI) one read alone sometimes lands on
    // a frame that also rebuilds the shadow map or the reflection, and the same build measured 90
    // or 144 draw calls from run to run (CON-190). The median of seven is the frame the view draws
    // while moving; the worst one is printed next to it.
    const frames = [], mirrored = [still?.reflections ?? 0];
    for (let i = 0; i < 7; i++) {
      await b.wheel(-35, 300, 450);
      await b.ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
      const c = await b.ev(`window.__studioCost && window.__studioCost()`);
      if (c) { frames.push(c); mirrored.push(c.reflections); }
    }
    if (!frames.length) { check(false, `${room} @ tier ${tier}: the view reported its cost`); continue; }
    frames.sort((x, y) => x.calls - y.calls);
    const cost = frames[frames.length >> 1];
    cost.worst = frames.at(-1).calls;
    cost.still = still?.calls;
    rows.push({ room, ...cost });
    // the mirror follows the eye on every step: each picture of a move has its own reflection (CON-261)
    check(mirrored.every((n, i) => i === 0 || n > mirrored[i - 1]), `${room} @ tier ${tier}: the reflection is drawn again while the camera moves (${mirrored.join(", ")})`);
    check(cost.tier === tier, `${room}: runs on the pinned step ${tier} (got ${cost.tier})`);
    check(cost.calls <= BUDGET[tier].calls, `${room} @ tier ${tier}: ${cost.calls} draw calls ≤ ${BUDGET[tier].calls}`);
    check(cost.triangles <= BUDGET[tier].tris, `${room} @ tier ${tier}: ${cost.triangles} triangles ≤ ${BUDGET[tier].tris}`);
  }
  await b.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
}

console.table(rows);
check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

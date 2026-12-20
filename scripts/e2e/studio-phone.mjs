// The room's furniture set on a phone (CON-355): a touch device opens on the lite set whatever its
// quality step, and on a step that draws the full set it moves up to it once the lite one has held,
// in place, without the drawn room showing again in between. The lowest step stays on the lite set;
// a computer opens on its step's set at once.
// Needs Google Chrome and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/studio-phone.mjs http://localhost:3112
import { checker, open, sleep } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3112";
const { check, done } = checker();

/** opens the living room on a pinned step; returns the set files asked for, in order, and whether the set ever left the screen */
async function visit({ w, h, touch, tier, watch }) {
  const b = await open(w, h);
  await b.send("Network.enable");
  if (touch) {
    await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await b.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" });
  }
  await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__studioTier = ${tier};` });
  const sets = [];
  b.on("Network.requestWillBeSent", (p) => {
    const file = p.request.url.split("?")[0].split("/").pop();
    if (/\.glb$/.test(file)) sets.push(file);
  });
  await b.go(`${base}/fr/configurateur?r=living&fresh=1`, { wait: 0 });
  // a CI runner draws on a shared software GPU: the set can take over a minute there
  let shown = false;
  for (const t0 = Date.now(); !shown && Date.now() - t0 < 90000; await sleep(250)) shown = await b.ev(`!!window.__studioDrawn?.set`);
  // from here the set must stay on screen, through the swap (nothing to watch if it never came)
  let left = false;
  for (let t = 0; shown && t < watch; t += 100) {
    if (!(await b.ev(`!!window.__studioDrawn?.set`))) left = true;
    await sleep(100);
  }
  await b.still({ quiet: 300, max: 15000 });
  const tierNow = await b.ev(`window.__studioCost && window.__studioCost().tier`);
  const errors = [...b.errors];
  b.close();
  return { sets, shown, left, tierNow, errors };
}

const lite = (f) => /-lite\./.test(f);

{
  const r = await visit({ w: 390, h: 844, touch: true, tier: 1, watch: 14000 });
  check(r.shown, "phone, step 1: the set shows");
  check(r.sets.length > 0 && lite(r.sets[0]), `phone, step 1: the lite set comes first (${r.sets.join(", ")})`);
  check(r.sets.some((f) => !lite(f)), `phone, step 1: the full set follows once the lite one has held (${r.sets.join(", ")})`);
  check(!r.left, "phone, step 1: the furniture never leaves the screen while the full set takes the lite one's place");
  check(r.tierNow === 1, `phone, step 1: still on its step (${r.tierNow})`);
  check(r.errors.length === 0, `phone, step 1: no errors in the console${r.errors.length ? `: ${r.errors.slice(0, 3).join(" | ")}` : ""}`);
}
{
  const r = await visit({ w: 390, h: 844, touch: true, tier: 0, watch: 10000 });
  check(r.shown, "phone, step 0: the set shows");
  check(r.sets.length > 0 && r.sets.every(lite), `phone, step 0: only the lite set (${r.sets.join(", ")})`);
  check(r.errors.length === 0, `phone, step 0: no errors in the console${r.errors.length ? `: ${r.errors.slice(0, 3).join(" | ")}` : ""}`);
}
{
  const r = await visit({ w: 1440, h: 900, touch: false, tier: 1, watch: 2000 });
  check(r.shown, "computer, step 1: the set shows");
  check(r.sets.length > 0 && r.sets.every((f) => !lite(f)), `computer, step 1: the full set at once (${r.sets.join(", ")})`);
  check(r.errors.length === 0, `computer, step 1: no errors in the console${r.errors.length ? `: ${r.errors.slice(0, 3).join(" | ")}` : ""}`);
}
process.exit(done() ? 1 : 0);

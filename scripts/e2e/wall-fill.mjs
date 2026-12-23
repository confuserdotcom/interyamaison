// Browser test for the living-room "wall fills up" section. Needs Google Chrome
// and a running build (npx next build && npx next start -p 3112), then:
//   node scripts/e2e/wall-fill.mjs http://localhost:3112/fr/pieces/salon 1440 900
import { checker, open, sleep } from "./browser.mjs";

const [url, W = "1440", H = "900"] = process.argv.slice(2); const w = +W, h = +H;
const { check, done } = checker();
const b = await open(w, h);
const state = () => b.ev(`(()=>{const s=document.querySelector('.wallfill'),g=s.querySelector('.wallfill-svg').getBoundingClientRect(),cs=getComputedStyle(s);
  return {y:scrollY,k:[0,1,2,3].map(i=>+cs.getPropertyValue('--k'+i)),top:g.top,gh:g.height,done:s.dataset.done,
  op:[...s.querySelectorAll('.wallfill-piece')].map(p=>+getComputedStyle(p).opacity),href:s.querySelector('.wallfill-copy .btn').getAttribute('href')}})()`);

const hydrated = async (page) => { for (let i = 0; i < 100; i++) { if (await page.ev("!!document.querySelector('.wallfill')?.style.getPropertyValue('--k0')")) return; await sleep(200); } };
await b.go(url); await hydrated(b);
const s0 = await state();
check(s0.k.every((v) => v === 0) && s0.op.every((v) => v === 0), "bare wall before reaching it");

// scroll with the wheel, 60px at a time
const samples = [];
for (let i = 0; i < 80; i++) { await b.wheel(60); await sleep(140); samples.push(await state()); }
check(samples.every((s) => s.k.every((v, i) => i === 0 || v <= s.k[i - 1] + 0.02)), "pieces go up in order: sun, left, right, guides");
check(samples.every((s, j) => j === 0 || s.k.every((v, i) => v >= samples[j - 1].k[i] - 0.002)), "nothing comes down while scrolling down");
check(samples.some((s) => s.k[0] > 0.95 && s.k[3] < 0.05), "there is a moment with the sun up and the guides not yet");
check(samples.every((s, j) => j === 0 || s.k.filter((v, i) => v > 0.5 && samples[j - 1].k[i] <= 0.5).length <= 1), "at most one piece arrives per wheel step");
const first = samples.find((s) => s.k[0] > 0.05), full = samples.find((s) => s.k.every((v) => v > 0.95));
check(first && full, "the wall fills completely during the scroll");
if (first && full) {
  console.log(`  first piece at scrollY ${first.y}, wall done at ${full.y}: ${full.y - first.y}px`);
  check(full.y - first.y >= 400, "the wall fills over at least 400px of real scroll");
  const vis = (Math.min(h, full.top + full.gh) - Math.max(0, full.top)) / full.gh;
  console.log(`  drawing visible when done: ${(vis * 100).toFixed(0)}%`);
  check(vis >= 0.6, "drawing mostly on screen when the wall is done");
  check(samples.at(-1).op.every((v) => v === 1) && samples.at(-1).done === "1", "every piece fully visible at the end");
}

// a fast flick from a fresh page
await b.go(url + "?fresh=1"); await hydrated(b);
const f0 = await state();
check(f0.y === 0 && f0.k[0] === 0, "fresh page starts bare at the top");
await b.wheel(Math.round(f0.top + f0.gh));
const fl = [];
for (let i = 0; i < 14; i++) { await sleep(100); fl.push((await state()).k); }
console.log("  flick, sun every 100ms:", fl.map((k) => k[0].toFixed(2)).join(" "));
check(fl[0][0] < 0.6, "a flick does not put the sun up instantly");
check(fl.some((k) => k[0] > 0.05 && k[0] < 0.95), "the sun passes through in-between positions");
await sleep(2000); check((await state()).done === "1", "the wall settles finished");

// the button opens the sunburst in the living room, as the configurator shows it
// waits for the configurator's panel: a fixed 4 s was too short where 3D is drawn in software (CON-281)
await b.ev("document.querySelector('.wallfill-copy .btn').click()");
await b.wait("location.pathname.includes('/configurateur') && document.querySelector('input[name=shape]:checked')?.parentElement.textContent.trim() === (location.pathname.startsWith('/en') ? 'Sun' : 'Soleil')", 30000);
// the shape by its label, not its place in the list: the list grew from 6 shapes to 9
const cfg = await b.ev(`({ path: location.pathname, shape: document.querySelector('input[name=shape]:checked')?.parentElement.textContent.trim(), q: location.search })`);
console.log("  configurator:", JSON.stringify({ path: cfg.path, shape: cfg.shape }));
check(/^\/(fr|en)\/configurateur/.test(cfg.path) && /^(Soleil|Sun)$/.test(cfg.shape ?? "") && cfg.q.includes("s=sun") && cfg.q.includes("r=living"), "button opens the configurator on the sunburst, living room");
check(b.errors.length === 0, `no console errors${b.errors.length ? ": " + b.errors.join(" | ") : ""}`);
b.close();

// reduced motion: the finished wall straight away
const r = await open(w, h, { reduce: true });
await r.go(url); await hydrated(r);
const rs = await r.ev(`(()=>{const s=document.querySelector('.wallfill'),cs=getComputedStyle(s);return {k:[0,1,2,3].map(i=>+cs.getPropertyValue('--k'+i)),done:s.dataset.done}})()`);
check(rs.k.every((v) => v === 1) && rs.done === "1", "reduced motion shows the finished wall");
r.close();
process.exit(done() ? 1 : 0);

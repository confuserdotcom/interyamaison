// Browser test for the three scroll moments from the board: the logo
// assembling on the home page, "A day at the atelier" and "Through the arch"
// on the showroom page. Needs Google Chrome and a running build, then:
//   node scripts/e2e/moments.mjs http://localhost:3112 1440 900 [shots-dir]
// Scrolls with the mouse wheel like a person, then flicks, then checks
// reduced motion. With a shots folder it saves screenshots along the way.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H;
const { check, done } = checker();
const shot = async (b, name) => {
  if (!shots) return;
  const r = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 70 });
  writeFileSync(join(shots, `${name}-${w}.jpg`), Buffer.from(r.data, "base64"));
};
const monotone = (xs, eps = 0.003) => xs.every((v, i) => i === 0 || v >= xs[i - 1] - eps);

/** wheels down 60px at a time, sampling `state` after each step */
async function wheelThrough(b, state, steps, snaps = []) {
  const out = [], taken = new Set();
  for (let i = 0; i < steps; i++) {
    await b.wheel(60); await sleep(140);
    const s = await state();
    out.push(s);
    for (const { name, when } of snaps) if (!taken.has(name) && when(s)) { taken.add(name); await shot(b, name); }
  }
  return out;
}

// ---------- the logo assembling (home) ----------
{
  const b = await open(w, h);
  const state = () => b.ev(`(()=>{const s=document.querySelector('.assemble'),g=s.querySelector('.assemble-svg').getBoundingClientRect(),cs=getComputedStyle(s);
    return {y:scrollY,k:[0,1,2,3,4,5].map(i=>+cs.getPropertyValue('--k'+i)),top:g.top,gh:g.height,done:s.dataset.done,
    off:[...s.querySelectorAll('.assemble-piece')].map(p=>{const m=new DOMMatrix(getComputedStyle(p).transform);return Math.hypot(m.e,m.f)})}})()`);
  await b.go(`${base}/fr`);
  const s0 = await state();
  check(s0.k.every((v) => v === 0) && s0.off.every((v) => v > 100), "logo: the pieces wait on the sheet before the section is reached");
  const samples = await wheelThrough(b, state, 60, [{ name: "logo-mid", when: (s) => s.k[2] > 0.4 }, { name: "logo-done", when: (s) => s.done === "1" }]);
  check(samples.every((s) => s.k.every((v, i) => i === 0 || v <= s.k[i - 1] + 0.02)), "logo: pieces arrive in order");
  check(samples.every((s, j) => j === 0 || s.k.every((v, i) => v >= samples[j - 1].k[i] - 0.002)), "logo: nothing goes back while scrolling down");
  const first = samples.find((s) => s.k[0] > 0.05), full = samples.find((s) => s.done === "1");
  check(first && full, "logo: the mark assembles completely during the scroll");
  if (first && full) {
    console.log(`  first piece at scrollY ${first.y}, mark whole at ${full.y}: ${full.y - first.y}px`);
    check(full.y - first.y >= 350, "logo: assembly spreads over at least 350px of scroll");
    const vis = (Math.min(h, full.top + full.gh) - Math.max(0, full.top)) / full.gh;
    check(vis >= 0.7, `logo: the mark is on screen when it locks (${(vis * 100).toFixed(0)}% visible)`);
    check(full.off.every((v) => v < 0.5), "logo: every piece exactly in its place at the end");
  }
  // a fast flick
  await b.go(`${base}/fr?fresh=1`);
  const f0 = await state();
  await b.wheel(Math.round(f0.top + f0.gh));
  const fl = [];
  for (let i = 0; i < 12; i++) { await sleep(100); fl.push((await state()).k[0]); }
  console.log("  flick, first piece every 100ms:", fl.map((k) => k.toFixed(2)).join(" "));
  check(fl[0] < 0.7 && fl.some((k) => k > 0.05 && k < 0.95), "logo: a flick still shows the pieces travel");
  check(b.errors.length === 0, `logo: no console errors${b.errors.length ? ": " + b.errors.join(" | ") : ""}`);
  b.close();
}

// ---------- a day at the atelier ----------
for (const lang of ["fr", "en"]) {
  const b = await open(w, h);
  const state = () => b.ev(`(()=>{const v=document.querySelector('.daystrip-view'),r=v.getBoundingClientRect(),t=v.querySelector('.daystrip-track');
    const sec=document.querySelector('.daystrip');return {y:scrollY,hold:sec.getBoundingClientRect().height-innerHeight,p:+(v.dataset.p||0),top:r.top,vh:r.height,x:new DOMMatrix(getComputedStyle(t).transform).e,time:document.querySelector('.daystrip-time').textContent,drawn:v.querySelectorAll('.draw.in').length,
    frames:[...v.querySelectorAll('.daystrip-frame')].map(f=>{const q=f.getBoundingClientRect();return q.left>=-1&&q.right<=innerWidth+1&&q.top>=0&&q.bottom<=innerHeight})}})()`);
  await b.go(`${base}/${lang}/atelier`);
  const s0 = await state();
  check(s0.p === 0 && Math.abs(s0.x) < 0.5, `day ${lang}: the strip starts at the first scene`);
  check(s0.time === (lang === "fr" ? "8 h" : "8 am"), `day ${lang}: the clock starts at 8 (${s0.time})`);
  const samples = await wheelThrough(b, state, 90, lang === "fr" ? [{ name: "day-start", when: (s) => s.p > 0.02 }, { name: "day-mid", when: (s) => s.p > 0.5 }, { name: "day-end", when: (s) => s.p === 1 }] : []);
  check(monotone(samples.map((s) => s.p)), `day ${lang}: the strip only moves forward while scrolling down`);
  check(monotone(samples.map((s) => -s.x), 0.5), `day ${lang}: the track slides left, never back`);
  const end = samples.find((s) => s.p === 1), start = samples.find((s) => s.p > 0.01);
  check(!!end, `day ${lang}: the strip reaches the last scene`);
  check(!!start && start.drawn === 6, `day ${lang}: all six drawings are drawn before the strip starts sliding (${start?.drawn})`);
  if (end && start) {
    console.log(`  strip held for ${Math.round(end.hold)}px of scroll (${(end.hold / h).toFixed(2)} screens), slid from scrollY ${start.y} to ${end.y}`);
    check(end.hold <= h * 1.9, `day ${lang}: held for under two screens`);
  }
  check(samples.at(-1).time === (lang === "fr" ? "18 h" : "6 pm"), `day ${lang}: the clock ends at 18 h (${samples.at(-1).time})`);
  const seen = samples[0].frames.map((_, i) => samples.some((s) => s.frames[i]));
  check(seen.every(Boolean), `day ${lang}: each of the six scenes is fully on screen at some point (${seen.map((x) => (x ? "y" : "n")).join("")})`);
  const times = new Set(samples.map((s) => s.time));
  check(times.size >= 8, `day ${lang}: the clock ticks through the day (${[...times].join(", ")})`);
  check(b.errors.length === 0, `day ${lang}: no console errors${b.errors.length ? ": " + b.errors.join(" | ") : ""}`);
  b.close();
}

// ---------- through the arch (showroom) ----------
{
  const b = await open(w, h);
  const state = () => b.ev(`(()=>{const f=document.querySelector('.arch-reveal-photo'),r=f.getBoundingClientRect(),img=f.querySelector('img');
    const d=f.dataset;
    return {y:scrollY,p:+(d.p||0),top:r.top,fh:r.height,fw:r.width,inTop:+d.top,side:+d.side,radius:+d.radius,loaded:img.complete&&img.naturalWidth>0,
    scale:new DOMMatrix(getComputedStyle(f.firstElementChild).transform).a}})()`);
  await b.go(`${base}/fr/showroom`);
  const s0 = await state();
  check(s0.p === 0 && (s0.fw - 2 * s0.side) / s0.fw < 0.7 && s0.radius > 50, `arch: starts as a narrow arch (${Math.round(s0.fw - 2 * s0.side)} of ${Math.round(s0.fw)}px, radius ${Math.round(s0.radius)})`);
  const samples = await wheelThrough(b, state, 60, [{ name: "arch-start", when: (s) => s.top < h * 0.7 }, { name: "arch-mid", when: (s) => s.p > 0.5 }, { name: "arch-open", when: (s) => s.side < 0.5 && s.radius < 0.5 }]);
  check(monotone(samples.map((s) => s.fw - 2 * s.side), 0.5), "arch: only widens while scrolling down");
  const open_ = samples.find((s) => s.side < 0.5 && s.inTop < 0.5 && s.radius < 0.5);
  check(!!open_, "arch: opens out to the full picture");
  if (open_) {
    console.log(`  full at scrollY ${open_.y}, photo top at ${Math.round(open_.top)}px, ${Math.round(open_.fh)}px tall`);
    check(open_.top <= h * 0.12 && open_.top + open_.fh >= h * 0.95, "arch: when fully open the photo covers the screen");
    check(Math.abs(open_.scale - 1) < 0.01, "arch: and the zoom has settled");
  }
  check(samples.some((s) => s.loaded), "arch: the showroom photo is loaded");
  // a fast flick straight past it
  await b.go(`${base}/fr/showroom?fresh=1`);
  const f0 = await state();
  await b.wheel(Math.round(f0.top));
  const fl = [];
  for (let i = 0; i < 12; i++) { await sleep(100); fl.push((await state()).p); }
  console.log("  flick, arch every 100ms:", fl.map((k) => k.toFixed(2)).join(" "));
  check(fl[0] < 0.8 && fl.some((k) => k > 0.05 && k < 0.95), "arch: a flick still shows it open up");
  check(b.errors.length === 0, `arch: no console errors${b.errors.length ? ": " + b.errors.join(" | ") : ""}`);
  b.close();
}

// ---------- reduced motion: everything shown finished ----------
{
  const r = await open(w, h, { reduce: true });
  await r.go(`${base}/fr`);
  const k = await r.ev(`(()=>{const cs=getComputedStyle(document.querySelector('.assemble'));return [0,1,2,3,4,5].map(i=>+cs.getPropertyValue('--k'+i))})()`);
  check(k.every((v) => v === 1), "reduced motion: the logo is whole");
  await r.go(`${base}/fr/atelier`);
  const d = await r.ev(`(()=>{const v=document.querySelector('.daystrip-view');return {o:getComputedStyle(v).overflowX,pin:getComputedStyle(document.querySelector('.daystrip-stage')).position,time:document.querySelector('.daystrip-time').textContent}})()`);
  check(d.time === "18 h", `reduced motion: the clock shows the end of the day (${d.time})`);
  check(d.o === "auto" && d.pin !== "sticky", `reduced motion: the strip is a plain row to swipe (${d.o}, ${d.pin})`);
  await r.go(`${base}/fr/showroom`);
  const a = await r.ev(`(()=>{const d=document.querySelector('.arch-reveal-photo').dataset;return [+d.side,+d.top,+d.radius]})()`);
  check(a.every((v) => v === 0), `reduced motion: the showroom photo is shown whole (${a})`);
  check(r.errors.length === 0, `reduced motion: no console errors${r.errors.length ? ": " + r.errors.join(" | ") : ""}`);
  r.close();
}
process.exit(done() ? 1 : 0);

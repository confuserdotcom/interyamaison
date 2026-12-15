// Browser test for the bathroom "Lights on" section. Needs Google Chrome and a
// running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/lights-on.mjs http://localhost:3112/fr/pieces/salle-de-bain 1440 900
//   node scripts/e2e/lights-on.mjs http://localhost:3112/en/pieces/salle-de-bain 390 844
import { CHROME } from "./browser.mjs";
import { spawn } from "node:child_process"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const [url, W = "1440", H = "900"] = process.argv.slice(2); const w = +W, h = +H;
const port = 9500 + Math.floor(Math.random() * 150);
if (!CHROME) throw new Error("Chrome not found; set CHROME=/path/to/chrome");
const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "e-"))}`, `--window-size=${w},${h}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let t;
for (let i = 0; i < 40; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(t.find((x) => x.type === "page").webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const p = new Map(); const errs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) p.get(d.id)?.(d.result);
  if (d.method === "Runtime.exceptionThrown") errs.push(d.params.exceptionDetails.text);
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push(d.params.args.map((a) => a.value ?? a.description).join(" ")); };
const send = (method, params = {}) => new Promise((r) => { p.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.value;
const ready = async () => { for (let i = 0; i < 100; i++) { if (await ev("!!document.querySelector('.lights')?.style.getPropertyValue('--glow')")) return; await sleep(200); } };
let fails = 0; const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) fails++; };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
if (w < 600) await send("Emulation.setTouchEmulationEnabled", { enabled: false });
await send("Page.navigate", { url }); await sleep(1000); await ready();
const state = () => ev(`(()=>{const s=document.querySelector('.lights'),g=s.querySelector('.lights-svg').getBoundingClientRect(),cs=getComputedStyle(s);
 return {y:scrollY,on:+cs.getPropertyValue('--on'),glow:cs.getPropertyValue('--glow').trim(),top:g.top,gh:g.height,
 chips:[...s.querySelectorAll('.lights-tone')].map(b=>({on:b.classList.contains('on'),pressed:b.getAttribute('aria-pressed'),tag:b.tagName})),href:s.querySelector('.lights-copy .btn').getAttribute('href'),cta:s.querySelector('.lights-copy .btn').textContent}})()`);

// 1. at the top of the page the room is dark
let s0 = await state();
check(s0.on === 0, `dark before reaching it (on=${s0.on})`);
check(s0.chips.length === 3 && s0.chips.every((c) => c.tag === "BUTTON"), "three tone buttons");

// 2. scroll with the wheel, 60px at a time, as a person would
const samples = [];
for (let i = 0; i < 80; i++) {
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: 60 });
  await sleep(140);
  samples.push(await state());
}
const firstWhere = (f) => samples.find(f);
const a = firstWhere((s) => s.on >= 0.05), b = firstWhere((s) => s.on >= 0.95), warm = firstWhere((s) => s.chips[2].on);
check(a && b, "the light comes on during the scroll");
if (a && b) { console.log(`  light 5%→95% between scrollY ${a.y} and ${b.y}: ${b.y - a.y}px`); check(b.y - a.y >= 380, "light rises over at least 380px of real scroll"); }
check(!!warm, "reaches warm during the scroll");
if (warm) { const vis = (Math.min(h, warm.top + warm.gh) - Math.max(0, warm.top)) / warm.gh; console.log(`  drawing visible when warm: ${(vis * 100).toFixed(0)}%`); check(vis >= 0.6, "drawing mostly on screen when warm"); }
const ons = samples.map((s) => s.on); check(ons.every((v, i) => i === 0 || v >= ons[i - 1] - 0.001), "light never dims while scrolling down");

// 3. a fast flick from a fresh page: one big wheel throw past the drawing; the light still eases in
await send("Page.navigate", { url: "about:blank" }); await sleep(300); await send("Page.navigate", { url: url + "?fresh=1" }); await sleep(1000); await ready();
const s3 = await state();
check(s3.on === 0 && s3.y === 0, `fresh page starts dark at the top (y=${s3.y}, on=${s3.on})`);
await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: Math.round(s3.top + s3.gh) });
const flick = [];
for (let i = 0; i < 12; i++) { await sleep(100); flick.push((await state()).on); }
console.log("  flick, on every 100ms:", flick.map((v) => v.toFixed(2)).join(" "));
check(flick[1] < 0.6, "a fast flick does not light it instantly");
check(flick.some((v, i) => i > 0 && v > flick[0] && v < 1), "the light passes through in-between values");
await sleep(1500); check((await state()).on === 1, "it settles fully lit");

// 4. pick each tone with a real click
// The page scrolls smoothly, so scrollIntoView keeps moving for a while; a press during that
// glide stops the scroll instead of pressing, on a phone as here, and the check flaked (CON-191).
// Click only once the button has held the same place for three frames in a row.
const still = async (i) => {
  let last = "", same = 0;
  for (let n = 0; n < 150; n++) {
    const r = await ev(`new Promise((ok)=>requestAnimationFrame(()=>{const r=document.querySelectorAll('.lights-tone')[${i}].getBoundingClientRect();ok({x:r.x+r.width/2,y:r.y+r.height/2})}))`);
    const key = `${r.x},${r.y}`;
    same = key === last ? same + 1 : 0; last = key;
    if (same >= 3) return r;
  }
  throw new Error(`tone ${i} never stopped moving`);
};
for (const [i, k] of [[0, "cool"], [1, "neutral"], [2, "warm"]]) {
  await ev(`document.querySelectorAll('.lights-tone')[${i}].scrollIntoView({block:'center'})`);
  const box2 = await still(i);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: box2.x, y: box2.y, button: "left", clickCount: 1 });
  await sleep(1800);
  const s = await state();
  check(s.chips[i].pressed === "true" && s.chips[i].on && s.chips.filter((c) => c.pressed === "true").length === 1, `click ${k}: that button is pressed and highlighted`);
  check(s.href.includes(`k=${k}`) && s.href.includes("l=back"), `click ${k}: button opens the configurator backlit in ${k}`);
  console.log(`  ${k}: glow ${s.glow}, cta "${s.cta}"`);
}
// the pick survives scrolling
await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: -300 }); await sleep(1200);
check((await state()).chips[2].pressed === "true" && (await state()).href.includes("k=warm"), "scrolling back keeps the picked tone");

// 5. keyboard: focus the first tone and press Space
await ev("document.querySelectorAll('.lights-tone')[0].focus()");
await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
await sleep(600);
check((await state()).href.includes("k=cool"), "keyboard Space picks a tone");

// 6. follow the main button into the configurator and read its own controls
await ev("document.querySelector('.lights-copy .btn').click()"); await sleep(4000);
const loc = await ev("location.pathname+location.search");
check(/^\/(fr|en)\/configurateur/.test(loc), `button lands on the configurator`);
const cfg = await ev(`(()=>{const pick=(n,ids)=>{const r=[...document.querySelectorAll('input[name='+n+']')];const i=r.findIndex(x=>x.checked);return ids[i]};
  return {led:pick('led',['none','back','front']),tone:pick('tone',['warm','neutral','cool'])}})()`);
console.log("  configurator controls:", JSON.stringify(cfg));
check(cfg.led === "back" && cfg.tone === "cool", "configurator opens backlit with Cool selected");
check(errs.length === 0, `no console errors${errs.length ? ": " + errs.join(" | ") : ""}`);
console.log(fails ? `${fails} FAILED` : "ALL PASSED"); c.kill(); process.exit(fails ? 1 : 0);

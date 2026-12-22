// The hand on the studio's 3D view (CON-421): a drag looks around wherever it starts, a tap picks
// the piece up and only then does a drag move it, two fingers always zoom, and a right-click opens a
// short menu. At 390 it uses real touches, at 1440 the mouse and the keyboard.
// Needs Google Chrome and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/studio-hand.mjs http://localhost:3112 1440 900 [shots-dir] [fr|en]
//   node scripts/e2e/studio-hand.mjs http://localhost:3112 390 844 [shots-dir] [fr|en]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "1440", H = "900", shots, langArg] = process.argv.slice(2);
const w = +W, h = +H, phone = w < 600;
const lang = langArg ?? (phone ? "en" : "fr");
const { check, done } = checker();
const b = await open(w, h);
if (shots) mkdirSync(shots, { recursive: true });
await b.init("window.__studioTier = 0;");
if (phone) await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

async function shot(name) {
  if (!shots) return;
  const res = await b.send("Page.captureScreenshot", { format: "png" });
  if (res?.data) writeFileSync(join(shots, `hand-${name}-${w}-${lang}.png`), Buffer.from(res.data, "base64"));
}
const mouse = (type, x, y, { button = "left", buttons = 1 } = {}) => b.send("Input.dispatchMouseEvent", { type, x, y, button, buttons, clickCount: 1 });
const touch = (type, points) => b.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
async function tap(x, y) {
  if (phone) { await touch("touchStart", [[x, y]]); await sleep(40); await touch("touchEnd", []); }
  else { await mouse("mouseMoved", x, y, { buttons: 0 }); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y, { buttons: 0 }); }
  await sleep(500);
}
async function drag(x, y, dx, dy = 0) {
  const n = 12;
  if (phone) await touch("touchStart", [[x, y]]); else await mouse("mousePressed", x, y);
  for (let i = 1; i <= n; i++) {
    if (phone) await touch("touchMove", [[x + (dx * i) / n, y + (dy * i) / n]]); else await mouse("mouseMoved", x + (dx * i) / n, y + (dy * i) / n);
    await sleep(25);
  }
  if (phone) await touch("touchEnd", []); else await mouse("mouseReleased", x + dx, y + dy, { buttons: 0 });
  await b.still();
}
const query = () => b.ev("Object.fromEntries(new URLSearchParams(location.search))");
const moving = () => b.ev("!!document.querySelector('.studio-view[data-moving]')");
const camera = () => b.ev("window.__studioCost().camera");
/** wait until the camera has stopped: the same place over 3 drawn frames, not over a time */
async function stopped(max = 40000) {
  const frames = "new Promise((done)=>{let n=3;const next=()=>n--?requestAnimationFrame(next):done(window.__studioCost().camera);next()})";
  let last = await camera();
  for (const t0 = Date.now(); Date.now() - t0 < max;) {
    const now = await b.ev(frames);
    if (Math.hypot(...now.map((v, i) => v - last[i])) < 1e-5) return;
    last = now;
  }
  console.log(`(the camera was still moving after ${max} ms: going on)`);
}
const distance = ([x, y, z]) => Math.hypot(x, y - 1.35, z);
const turned = (p, q) => Math.abs(Math.atan2(p[0], p[2]) - Math.atan2(q[0], q[2]));
const menu = () => b.ev("[...document.querySelectorAll('.studio-menu [role=menuitem]')].map(e=>e.dataset.menu)");
const inHand = () => b.ev("[...document.querySelectorAll('.kind-switch input')].findIndex(i=>i.checked)");
async function load(q) {
  await b.go(`${base}/${lang}/configurateur?${q}&fresh=1`, { wait: 0 });
  await b.wait("!!document.querySelector('.studio-view canvas')", 20000);
  await b.still({ set: true });
}
/** a place on the view, as shares of its width and height */
async function at(fx, fy) {
  const r = await b.ev("(()=>{const r=document.querySelector('.studio-view canvas').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()");
  return [r[0] + r[2] * fx, r[1] + r[3] * fy];
}
const midY = phone ? 0.3 : 0.42;

// a wood wall that fills most of the view: the case that could not be turned
await load("type=wood&style=slats&w=300&h=250&r=living");
await shot("open");
const words = await b.ev("document.querySelector('.studio-hint')?.innerText.trim()");
check(!!words, `the tip says how it works (${words})`);
let [x, y] = await at(0.5, midY);
let q0 = await query(), c0 = await camera();
await drag(x, y, phone ? 60 : 150);
let q1 = await query(), c1 = await camera();
check(q1.x === q0.x && q1.y === q0.y, `a drag that starts on the wood wall leaves it in place (x ${q0.x}, ${q1.x})`);
check(turned(c0, c1) > 0.1, `it turns the room (${turned(c0, c1).toFixed(2)} rad)`);
check(!(await moving()), "and does not pick the piece up");
if (phone) check(await b.ev("getComputedStyle(document.querySelector('.studio-hint')).display === 'none'"), "the tip goes with the first touch");

// a tap picks it up, a drag then moves it and the room holds still
await tap(x, y);
check(await moving(), "a tap picks the piece up");
check(await b.ev("!!document.querySelector('[data-move-done]')"), "the view says so, with a way out");
await shot("moving");
// the view glides to a stop after the turn above, a little on each drawn frame. On a runner whose frames
// come seconds apart `still` takes the gap between two of them for the end: wait until it has really stopped
await stopped();
c0 = await camera();
await drag(x, y, phone ? 40 : 90);
q1 = await query(); c1 = await camera();
check(+q1.x > +(q0.x ?? 0) + 5, `now a drag moves it (x ${q0.x} to ${q1.x})`);
check(turned(c0, c1) < 0.001, `and the room does not turn with it (${turned(c0, c1).toFixed(4)} rad)`);

if (phone) {
  await b.click("[data-move-done]");
  await sleep(300);
  check(!(await moving()), "\"Done\" puts it down");
  const small = await b.ev("[...document.querySelectorAll('.studio-moving button,.studio-quick .chip')].filter(e=>e.getBoundingClientRect().height<44).length");
  check(small === 0, "every control over the view is 44 px high");
  await b.click("#tab-position");
  await sleep(500);
  check(await moving(), "the position step picks the piece up by itself");
  await shot("position");
  const over = await b.ev("document.documentElement.scrollWidth > innerWidth");
  check(!over, "nothing is wider than the screen");
} else {
  await b.key("Escape");
  check(!(await moving()), "Escape puts it down");
}

// a mirror on a wood wall: the piece that is not in hand
await load(`r=living&s=arch&w=70&h=140&y=90&more=${encodeURIComponent("type=wood&style=slats&w=300&h=250&x=0&y=5")}`);
check((await b.ev("document.querySelector('[data-wall-pieces]')?.dataset.wallPieces")) === "2", "a mirror and a wood wall on the wall");
[x, y] = await at(phone ? 0.2 : 0.3, midY);
c0 = await camera();
await drag(x, y, phone ? 45 : 70);
check((await inHand()) === 0, "a slide that starts and ends on the wood wall does not pick it");
check(turned(c0, await camera()) > 0.05, "it turns the room");
await tap(x, y);
check((await inHand()) === 3 && (await moving()), "a tap on it does, ready to move");

if (phone) {
  // last on purpose: after a simulated pinch, headless Chrome turns the next page's touches into plain
  // clicks (the site before this change did the same), so no page is opened after it
  [x, y] = await at(0.35, midY);
  // two fingers on the piece that is picked up: a pinch, not a move
  await b.still();
  q0 = await query(); c0 = await camera();
  await touch("touchStart", [[x - 30, y]]);
  await sleep(40);
  await touch("touchStart", [[x - 30, y], [x + 30, y]]);
  for (let i = 1; i <= 10; i++) { await touch("touchMove", [[x - 30 - i * 5, y], [x + 30 + i * 5, y]]); await sleep(30); }
  await touch("touchEnd", []);
  await b.still();
  q1 = await query(); c1 = await camera();
  check(distance(c1) < distance(c0) - 0.3, `a pinch on the piece zooms in (${distance(c0).toFixed(2)} to ${distance(c1).toFixed(2)} m)`);
  check(q1.x === q0.x && q1.y === q0.y, "and leaves the piece in place");
  await touch("touchStart", [[x, y]]); await touch("touchMove", [[x + 20, y]]); await touch("touchCancel", []);
  await b.still();
  await b.click("[data-move-done]");
  await sleep(300);
  c0 = await camera();
  await drag(x, y, -60);
  check(turned(c0, await camera()) > 0.1, "after a touch the phone cancelled, the room still turns");
}

if (!phone) {
  await b.key("Escape");
  const right = async (px, py) => { await mouse("mouseMoved", px, py, { buttons: 0 }); await mouse("mousePressed", px, py, { button: "right", buttons: 2 }); await mouse("mouseReleased", px, py, { button: "right", buttons: 0 }); await sleep(500); };
  await load(`r=living&s=arch&w=70&h=140&y=90&more=${encodeURIComponent("type=wood&style=slats&w=300&h=250&x=0&y=5")}`);
  [x, y] = await at(0.3, midY);
  await right(x, y);
  let items = await menu();
  check(items.join() === "move,settings,centre,fit,remove", `a right-click on the wood wall opens its menu (${items})`);
  check((await inHand()) === 3, "and takes it in hand");
  await shot("menu");
  await b.key("ArrowDown");
  check((await b.ev("document.activeElement?.dataset.menu")) === "move", "the arrows walk the menu");
  await b.key("End");
  check((await b.ev("document.activeElement?.dataset.menu")) === "remove", "End goes to the last one");
  await b.key("Escape");
  check((await menu()).length === 0 && (await b.ev("document.activeElement?.classList.contains('studio-view')")), "Escape closes it, the focus is back on the view");
  await right(x, y);
  await b.click(".studio-menu [data-menu=move]");
  await sleep(300);
  check(await moving(), "\"Move\" picks the piece up");
  await b.click("#tab-view"); await sleep(300);
  await right(x, y);
  await b.click(".studio-menu [data-menu=settings]");
  // the focus moves on the next drawn frame, which can be late on a runner that draws 3D in software:
  // wait for it, and say how long it took or what has the focus instead
  const picked = Date.now();
  const opened = await b.wait("document.activeElement?.id === 'tab-piece' && document.activeElement.getAttribute('aria-selected') === 'true'");
  check(opened, `"Size and finish" opens the first step (${opened ? `${Date.now() - picked} ms` : `the focus is on ${await b.ev("document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName")}`})`);
  await right(x, y);
  await b.click(".studio-menu [data-menu=remove]");
  await sleep(500);
  check((await b.ev("document.querySelector('[data-wall-pieces]')?.dataset.wallPieces")) === "1", "\"Take off the wall\" takes it off");
  // the bare wall now, where the wood was
  await b.still();
  await right(x, y);
  items = await menu();
  check(items.join() === "reset,wall,dims", `a right-click on the room opens the shorter one (${items})`);
  await shot("menu-room");
  await mouse("mousePressed", x + 5, y - 60); await mouse("mouseReleased", x + 5, y - 60, { buttons: 0 });
  await sleep(300);
  check((await menu()).length === 0, "a click elsewhere closes it");
  const [ex, ey] = await at(0.985, 0.97);
  await right(ex, ey);
  const r = await b.ev("(()=>{const e=document.querySelector('.studio-menu');if(!e)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right-innerWidth,r.bottom-innerHeight]})()");
  await b.ev("window.scrollBy(0, scrollY > 10 ? -6 : 6)");
  await sleep(300);
  check((await menu()).length > 0, "a page that shifts by a few px leaves it open");
  check(!!r && r[0] >= 0 && r[1] >= 0 && r[2] <= 0 && r[3] <= 0, `in the corner it stays on the screen (${r})`);
}
check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
process.exit(done() ? 1 : 0);

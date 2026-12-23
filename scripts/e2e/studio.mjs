// Browser test for the 3D configurator. Needs Google Chrome, ffmpeg and a
// running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/studio.mjs http://localhost:3112 1440 900 [shots-dir]
//   node scripts/e2e/studio.mjs http://localhost:3112 390 844 [shots-dir]
// For every room it checks that the canvas draws a real picture (not blank,
// not one flat colour), that a person can still drag the mirror and turn the
// room with the mouse, and that nothing logs an error. Screenshots go to
// shots-dir when given, to compare before and after a change by eye.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

// where the room sets are served from: the site, or storage (lib/roomFiles.json, ADR 0003).
// A build made with NEXT_PUBLIC_ROOMS_BASE (CI, and local tests: CON-259) serves them from there
// instead, so they are not downloaded from the live storage on every run.
function roomsOverride() {
  if (process.env.NEXT_PUBLIC_ROOMS_BASE) return process.env.NEXT_PUBLIC_ROOMS_BASE;
  try {
    const env = readFileSync(join(import.meta.dirname, "..", "..", ".env.local"), "utf8");
    return env.match(/^NEXT_PUBLIC_ROOMS_BASE=(\S+)/m)?.[1];
  } catch {
    return undefined;
  }
}
const ROOMS = roomsOverride() || JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "lib", "roomFiles.json"), "utf8")).base;

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H;
const rooms = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"];
const { check, done } = checker();
const b = await open(w, h);
// one quality step for the whole run: the frame-rate monitor may step up or down between two
// page loads, and two screenshots compared here must come from the same step (CON-261)
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__studioTier = 1;" });
// On a slow line the studio keeps the plain room and downloads no set (lib/roomSet.ts slowNetwork).
// Chrome guesses the line from recent downloads, and after a few heavy rooms it sometimes guessed
// "3g": the set was skipped and its check saw "0 file(s)" in 4 of 20 runs (CON-45). This test is
// about the fast line; the slow one has its unit tests.
await b.init(`Object.defineProperty(Navigator.prototype,"connection",{configurable:true,get:()=>({effectiveType:"4g",saveData:false,downlink:10,rtt:50})})`);
// a promotion running in the database puts a strip above the header: it scrolls away between two
// pictures and the view moves with it, which reads as a camera that did not come back (CON-45)
await b.init(`document.addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent=".promo-banner{display:none}";document.head.append(s)})`);
// every address the page asks for, noted when the request starts (CON-258). A resource entry only
// appears once a download ends: from slow storage a room's set (several MB) can still be coming
// when its check runs, while the plain room already draws, and the check read "0 file(s)".
await b.init(`(()=>{const seen=window.__requested=[];const note=(u)=>{try{seen.push(new URL(u,location.href).href)}catch{}};const f=window.fetch;window.fetch=function(i){note(typeof i==="string"||i instanceof URL?i:i.url);return f.apply(this,arguments)};const o=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){note(u);return o.apply(this,arguments)}})()`);
if (shots) mkdirSync(shots, { recursive: true });

/**
 * grey-level spread of the part `at` (px) of a PNG, then of the fraction
 * `crop` of that, through ffmpeg: 0 means one flat colour
 */
function spread(png, at, crop) {
  const pick = `crop=${at.w}:${at.h}:${at.x}:${at.y}`;
  const vf = crop ? `${pick},crop=iw*${crop[2]}:ih*${crop[3]}:iw*${crop[0]}:ih*${crop[1]},scale=32:-1` : `${pick},scale=160:100`;
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: png });
  let sum = 0, sq = 0;
  for (const v of raw) { sum += v; sq += v * v; }
  const n = raw.length, mean = sum / n;
  return { sd: Math.sqrt(sq / n - mean * mean), mean, raw };
}
/** mean grey difference between two shots of the same size: 0 means the same picture */
const differ = (a, b) => a.raw.reduce((t, v, i) => t + Math.abs(v - b.raw[i]), 0) / a.raw.length;

const box = () => b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');if(!c)return null;const r=c.getBoundingClientRect();return {x:r.left,y:r.top+scrollY,w:r.width,h:r.height}})()`);
/** the view as it is on screen now: it is sticky, so it stays in sight wherever the panel is scrolled */
const onScreen = () => b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');if(!c)return null;const r=c.getBoundingClientRect();const t=Math.max(0,r.top),bt=Math.min(innerHeight,r.bottom);return {x:Math.round(r.left),y:Math.round(t),w:Math.floor(r.width/2)*2,h:Math.floor((bt-t)/2)*2}})()`);
async function shot(name, crop) {
  await sleep(300);
  // when the view last drew, before the capture: newFrame() waits for a later one
  const drawn = (await b.ev("window.__studioDrawn?.last ?? 0")) || 0;
  let res;
  // headless Chrome sometimes refuses a capture while the GPU is busy: try again
  for (let i = 0; i < 4 && !res?.data; i++) {
    if (i) await sleep(800);
    res = await b.send("Page.captureScreenshot", { format: "png" });
  }
  const at = await onScreen();
  if (!res?.data || !at || at.h < 100) throw new Error(`could not capture ${name}: ${JSON.stringify(at)}`);
  const png = Buffer.from(res.data, "base64");
  if (shots) writeFileSync(join(shots, `${name}-${w}.png`), png);
  return { ...spread(png, at, crop), png, at, drawn };
}
/** Waits until the camera has stood still for 3 s (40 s at most). Where a frame takes a second (3D drawn in
 * software on a CI runner), `still` can take the gap between two frames of a flight for its end (CON-281). */
async function landed() {
  const camera = () => b.ev("(window.__studioCost?.().camera ?? []).join()");
  let last = await camera(), since = Date.now();
  for (const t0 = Date.now(); Date.now() - since < 3000 && Date.now() - t0 < 40_000;) {
    await sleep(250);
    const now = await camera();
    if (now !== last) { last = now; since = Date.now(); }
  }
}
/**
 * Waits until the view has drawn again since `since` (a shot's `drawn`). An animation runs on the
 * clock, but a computer drawing in software may take seconds a frame: without a new frame, two
 * shots seconds apart are the same picture (CON-281).
 */
const newFrame = (since) => b.wait(`(window.__studioDrawn?.last ?? 0) > ${since}`, 30000);
/** the same screenshot, measured on another part of the view */
const part = (s, crop) => spread(s.png, s.at, crop);
const query = () => b.ev(`Object.fromEntries(new URLSearchParams(location.search))`);
// the link is written a moment after a change (a 120 ms timer, seconds on the runner): read it until it
// shows the whole wanted position, then give back what it shows, so a failing check names the real value
const linkShows = async (ok, ms = 15000) => {
  let q = await query();
  for (let t = 0; t < ms && !ok(q); t += 200) { await sleep(200); q = await query(); }
  return q;
};

for (const room of rooms) {
  await b.go(`${base}/fr/configurateur?r=${room}&fresh=1`, { wait: 0 });
  // the scene is loaded on demand: wait until the canvas exists and has drawn
  for (let i = 0; i < 40 && !(await box()); i++) await sleep(250);
  await b.still({ set: true });
  const r = await box();
  check(!!r && r.w > 200 && r.h > 200, `${room}: canvas is on the page (${r && Math.round(r.w)}x${r && Math.round(r.h)})`);
  const s = await shot(room);
  check(s.sd > 8, `${room}: the picture has detail (grey spread ${s.sd.toFixed(1)})`);
  check(s.mean > 40 && s.mean < 235, `${room}: neither black nor blown out (mean ${s.mean.toFixed(0)})`);
  // the baked set came from where the manifest says, not from a stale copy elsewhere: every request
  // for it, finished or still downloading. It can start just after the view settles on the plain
  // room: give it 5 s to start.
  let sets = [];
  for (let i = 0; i < 20 && !sets.length; i++) {
    if (i) await sleep(250);
    sets = await b.ev(`[...new Set([...(window.__requested||[]),...performance.getEntriesByType('resource').map(e=>e.name)])].filter(n=>/\\.(glb|hdr)(\\?|$)/.test(n) && n.includes('/${room}'))`);
  }
  const from = new URL(ROOMS, base).href;
  check(sets.length > 0 && sets.every((n) => n.startsWith(from)), `${room}: the set is downloaded from ${from} (${sets.length} file(s))`);
}

/** opens the studio and waits for the set and a still picture; `moving`: the view never stops drawing (an RGB neon), wait for the set only; `max`: how long to wait, ms */
async function load(q, { moving = false, max = 15000 } = {}) {
  await b.go(`${base}/fr/configurateur?${q}&fresh=1`, { wait: 0 });
  for (let i = 0; i < 40 && !(await box()); i++) await sleep(250);
  await b.still({ set: true, quiet: moving ? 0 : 500, max });
}
/** clicks a quick-bar chip by its label, with the mouse, as a person would */
async function clickChip(label) {
  const at = await b.ev(`(()=>{const el=[...document.querySelectorAll('.studio-quick .chip')].find(c=>c.textContent.includes(${JSON.stringify(label)}));if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  if (!at) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  await b.still();
  return true;
}

/** picks a time of day in the view's list, as a person choosing from it would */
async function pickMoment(id) {
  const ok = await b.ev(`(()=>{const el=document.querySelector('.studio-quick .chip-select select');if(!el||![...el.options].some(o=>o.value===${JSON.stringify(id)}))return false;el.focus();const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(el,${JSON.stringify(id)});el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await b.still();
  return ok;
}

// the back LED really lights the wall beside the mirror, in the evening most of all
// (a strip of wall just right of an 80 x 160 arch, measured on the screenshot)
// on a phone the camera frames the mirror differently, so the strip moves (and since CON-63 the
// picture sits above the chips at the bottom, a little smaller: the strip moves out with the frame)
const besideMirror = w < 600 ? [0.64, 0.25, 0.025, 0.2] : [0.64, 0.32, 0.03, 0.12];
// plain wall well away from the mirror, at the same height: the light the room gives anyway.
// The glow is measured against it in the same screenshot, so exposure drifting between two
// page loads (the studio light arriving, a frame not yet settled) cannot fake or hide it.
// (on a phone the right edge holds the undo/redo tools: take the left side instead)
const farWall = w < 600 ? [0.04, 0.25, 0.03, 0.2] : [0.9, 0.32, 0.03, 0.12];
const glow = (s) => s.mean - part(s, farWall).mean;
const spec = "r=living&s=arch&w=80&h=160";
// on the lowest quality step and on the one it starts from: the lowest draws straight to the screen,
// and its halo was two to three times too strong there (CON-45). Pinned, so the machine does not choose.
const evenings = [];
for (const step of [0, 1]) {
  const pin = await b.init(`window.__studioTier=${step}`);
  await load(`${spec}&l=none`);
  const dark = await shot(`led-none-${step}`, besideMirror);
  await load(`${spec}&l=back&k=warm`);
  const lit = await shot(`led-back-${step}`, besideMirror);
  // in daylight a back light is faint, as in a real room: it only has to show
  check(glow(lit) > glow(dark) + 0.3 && glow(lit) < glow(dark) + 6, `step ${step}: back LED tints the wall beside the mirror, only faintly by day (${glow(dark).toFixed(1)} to ${glow(lit).toFixed(1)} above the far wall)`);
  check(await pickMoment("evening"), `step ${step}: the time of day offers the evening`);
  const eveningLit = await shot(`led-back-evening-${step}`, besideMirror);
  await load(`${spec}&l=none`);
  await pickMoment("evening");
  const eveningDark = await shot(`led-none-evening-${step}`, besideMirror);
  const more = glow(eveningLit) - glow(eveningDark);
  evenings.push(more);
  check(more > 5, `step ${step}: in the evening the LED glow stands out more (${glow(eveningDark).toFixed(1)} to ${glow(eveningLit).toFixed(1)} above the far wall)`);
  await b.uninit(pin);
}
check(evenings[0] < evenings[1] * 1.4 && evenings[0] > evenings[1] / 2, `the evening glow is about as strong on the lowest step as on the next (${evenings.map((v) => v.toFixed(1)).join(" and ")})`);
await load(`${spec}&l=front&k=cool`);
await shot("led-front");
await load(`r=bath&s=rect&w=80&h=100&b=1&f=none`);
await shot("bevel");

// a person drags the mirror on the wall with the mouse
// a wide mirror, so it covers the middle of the view on a phone too
await load("r=living&w=120&h=160");
const r = await box();
await b.ev(`window.scrollTo(0, ${Math.max(0, r.y - 10)})`); await sleep(400);
const top = r.y - (await b.ev("scrollY"));
// the mirror hangs in the middle of the wall, a little above the centre of the view; on a phone
// the picture is framed above the chips at the bottom (CON-63), so the mirror sits higher
const mx = r.x + r.w * 0.5, my = top + r.h * (w < 600 ? 0.25 : 0.42);
const before = await query();
const mouse = (type, x, y, buttons = 1) => b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
// a tap picks the mirror up, and only then does a drag move it (CON-421)
await mouse("mousePressed", mx, my); await mouse("mouseReleased", mx, my, 0); await sleep(500);
await mouse("mousePressed", mx, my);
for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", mx + i * 8, my); await sleep(30); }
await mouse("mouseReleased", mx + 96, my, 0);
await sleep(600);
const after = await query();
check(+after.x > +before.x, `dragging the mirror right moves it right (x ${before.x} to ${after.x})`);

// dragging the empty floor turns the room instead, and leaves the mirror where it is
const s1 = await shot("orbit-before");
// low on the left: empty wall and floor, clear of the buttons along the bottom edge
// (on a phone the chips take the bottom quarter of the view: stay above them)
const fx = r.x + r.w * 0.12, fy = top + Math.min(r.h, h) * (w < 600 ? 0.6 : 0.72);
await mouse("mousePressed", fx, fy);
for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", fx + i * 18, fy); await sleep(30); }
await mouse("mouseReleased", fx + 216, fy, 0);
// the orbit eases out frame by frame, which takes long in software WebGL: only its first move matters here
await sleep(900);
const s2 = await shot("orbit-after");
const still = await query();
check(still.x === after.x && still.y === after.y, "turning the room does not move the mirror");
// pixel by pixel: a turned room differs by ~12 grey levels on average, a still one by ~0
const turned = differ(s1, s2);
check(turned > 3, `turning the room changes the view (${turned.toFixed(1)} grey levels apart)`);

// every piece can be moved, not only mirrors: drag a wall panel and it follows, then
// drag it back from where the hand let go (the piece moved with the hand, so it is
// there). Snapping is covered by lib/placement.test.ts.
{
  await load("type=wood&style=panel&w=120&h=240&r=living");
  const pr = await box();
  await b.ev(`window.scrollTo(0, ${Math.max(0, pr.y - 10)})`); await sleep(400);
  const pt = pr.y - (await b.ev("scrollY"));
  const px = pr.x + pr.w * 0.5, py = pt + pr.h * 0.42;
  const p0 = await query();
  await mouse("mousePressed", px, py); await mouse("mouseReleased", px, py, 0); await sleep(500);
  await mouse("mousePressed", px, py);
  for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", px + i * 8, py); await sleep(30); }
  await mouse("mouseReleased", px + 96, py, 0);
  // the next press is aimed at where the panel was let go: wait until that position is drawn, or the
  // press hits the old picture, misses the panel and turns the room (a random failure on slow runs)
  await b.still();
  const p1 = await query();
  check(+p1.x > +(p0.x ?? 0) + 5, `dragging a wall panel right moves it right (x ${p0.x ?? 0} to ${p1.x})`);
  const qx = px + 96;
  await mouse("mousePressed", qx, py);
  for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", qx - i * 8, py); await sleep(30); }
  await mouse("mouseReleased", qx - 96, py, 0);
  await sleep(600);
  const p2 = await query();
  check(+p2.x < +p1.x - 5, `a second drag straight after moves it back (x ${p1.x} to ${p2.x})`);
}

// the finish close-up: opening "Cadre et verre" flies to the mirror's corner,
// options change in place, and the room comes back where it was
/** clicks, with the mouse, the element an expression finds, once scrolled into view */
async function clickEl(expr, scroll = true) {
  // the page scrolls smoothly: bring the element in, let the scroll settle, then aim
  // (on a phone the panel is a bottom sheet whose foot holds the price bar: aim mid-sheet)
  if (scroll) {
    // (scrollIntoView also scrolls the page; on a phone the studio is one screen, so put the page back)
    await b.ev(`(()=>{const el=${expr};if(el)el.scrollIntoView({block:${JSON.stringify(w < 900 ? "center" : "end")}});${w < 900 ? "window.scrollTo(0,0);" : ""}})()`);
    await sleep(900);
  }
  // a smooth scroll can take longer than 0.9 s on a busy runner: look again for up to 10 s (CON-281)
  const look = `(()=>{const el=${expr};if(!el)return null;const r=el.getBoundingClientRect();const x=r.left+Math.min(r.width/2,60),y=r.top+r.height/2;return document.elementFromPoint(x,y)&&el.contains(document.elementFromPoint(x,y))?{x,y}:null})()`;
  let at = await b.ev(look);
  for (let t = 0; !at && scroll && t < 20; t++) { await sleep(500); at = await b.ev(look); }
  if (!at) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  return true;
}
const summary = (t) => `[...document.querySelectorAll('details.group > summary')].find(s=>s.textContent.includes(${JSON.stringify(t)}))`;
const tabBtn = (t) => `[...document.querySelectorAll('.studio-panel [role=tab]')].find(s=>s.textContent.includes(${JSON.stringify(t)}))`;
const option = (t) => `[...document.querySelectorAll('.studio-panel .chip')].find(c=>c.textContent.trim()===${JSON.stringify(t)})`;

// the Position group: align buttons, a typed position in cm, arrow keys on the 3D view, and
// a line for screen readers that says where the piece is (a 60 x 80 print in the living room)
{
  await load("type=art&w=60&h=80&r=living");
  const tool = (t) => `document.querySelector('.studio-tools .tool[aria-label=${JSON.stringify(t)}]')`;
  check(await b.ev(`${tool("Annuler")}?.disabled === true && ${tool("Rétablir")}?.disabled === true`), "undo and redo are there and disabled before any change");
  check(await clickEl(tabBtn("Position")), "the Position tab opens with the mouse (print)");
  await sleep(500);
  const alignBtn = (t) => `[...document.querySelectorAll('.align-chips .chip')].find(c=>c.textContent.trim()===${JSON.stringify(t)})`;
  let q;
  check(await clickEl(alignBtn("À gauche")), "the align-left button is there");
  q = await linkShows((q) => +q.x === -260);
  check(+q.x === -260, `align left puts the print against the left margin (x ${q.x}, wanted -260)`);
  check(await clickEl(alignBtn("Sur le meuble")), "the living room has a 'centre on the furniture' button");
  q = await linkShows((q) => +q.x === 0 && +q.y === 104);
  check(+q.x === 0 && +q.y === 104, `over the furniture centres the print a hand above the sideboard (x ${q.x}, y ${q.y}, wanted 0, 104)`);
  check(await clickEl(alignBtn("À hauteur des yeux")), "the eye-level button is there");
  q = await linkShows((q) => +q.y === 110);
  check(+q.y === 110, `eye level puts the print's middle at 150 cm (bottom ${q.y}, wanted 110)`);
  // typing a position
  const field = `document.querySelector('.cm-input input[aria-label^="Depuis le centre"]')`;
  check(await clickEl(field), "the cm field for left and right is there");
  await b.ev(`${field}.select()`);
  await b.send("Input.insertText", { text: "40" });
  await b.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  q = await linkShows((q) => +q.x === 40);
  check(+q.x === 40, `typing 40 cm moves the print there (x ${q.x})`);
  // the typed move becomes its own undo step 400 ms after it, on a timer (useStudioState). A runner drawing
  // in software ran that timer late, and the arrows joined the typed step (CON-281). A timer started in the
  // page now fires after it, however slow the page.
  await b.ev("new Promise((r) => setTimeout(() => r(true), 450))");
  // arrow keys on the focused 3D view: 1 cm, 10 with Shift
  const y0 = +q.y;
  await b.ev(`document.querySelector('.studio-view').focus({preventScroll:true})`);
  const key = async (k, code, shift = false) => {
    for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 });
    await sleep(150);
  };
  await key("ArrowRight", 39);
  await key("ArrowUp", 38, true);
  q = await linkShows((q) => +q.x === 41 && +q.y === y0 + 10);
  check(+q.x === 41 && +q.y === y0 + 10, `arrow right moves 1 cm, Shift + up 10 cm (x ${q.x}, y ${q.y} from ${y0})`);
  const said = await b.ev(`document.querySelector('[data-where]')?.textContent ?? ""`);
  check(said === `${y0 + 10} cm du sol, 41 cm à droite du centre`, `screen readers hear where the print is ("${said}")`);
  // undo: the two key presses close together are one step; redo brings them back; Ctrl + Z works too
  await sleep(300);
  check(await clickEl(tool("Annuler")), "the undo button can be clicked");
  q = await linkShows((q) => +q.x === 40 && +q.y === y0);
  check(+q.x === 40 && +q.y === y0, `undo takes back the arrow keys in one step (x ${q.x}, y ${q.y})`);
  check(await clickEl(tool("Rétablir")), "the redo button can be clicked");
  q = await linkShows((q) => +q.x === 41 && +q.y === y0 + 10);
  check(+q.x === 41 && +q.y === y0 + 10, `redo puts them back (x ${q.x}, y ${q.y})`);
  await b.ev(`document.querySelector('.studio-view').focus({preventScroll:true})`);
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 2 });
  q = await linkShows((q) => +q.x === 40);
  check(+q.x === 40, `Ctrl + Z undoes too (x ${q.x})`);
  // the camera's ready-made views: "fit the piece" comes close, "starting view" goes back
  const viewBtn = (v) => `document.querySelector('.studio-panel [data-view=${JSON.stringify(v)}]')`;
  check(await clickEl(tabBtn("Vue")), "the View tab opens with the mouse");
  await sleep(400);
  const atTop = async (name) => { await b.ev("window.scrollTo(0,0)"); await sleep(700); return shot(name); };
  // the furniture can still be on its way after the undo steps: without it the first picture differs from the last
  await b.still({ set: true, max: 60000 });
  const home = await atTop("view-home");
  check(await clickEl(viewBtn("fit")), "the 'fit the piece' button is there");
  await b.still();
  const fit = await atTop("view-fit");
  check(await clickEl(viewBtn("reset")), "the 'starting view' button is there");
  await b.still();
  const back = await atTop("view-back");
  const moved = differ(home, fit), returned = differ(home, back);
  check(moved > 6 && returned < moved / 3, `fit flies the camera in, starting view brings it back (moved ${moved.toFixed(1)}, back ${returned.toFixed(1)})`);
  // tilt: typed in degrees, kept at most 15 either way, carried by the link, visible in the view
  const tiltField = `document.querySelector('.cm-input input[aria-label^="Inclinaison"]')`;
  await clickEl(tabBtn("Position"));
  await sleep(400);
  check(await clickEl(tiltField), "the tilt field is there for a print");
  await b.ev(`${tiltField}.select()`);
  await b.send("Input.insertText", { text: "40" });
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(800);
  q = await query();
  check(q.rot === "15", `a tilt past 15 degrees stops at 15 (rot ${q.rot})`);
  const tilted = await atTop("view-tilt");
  check(differ(back, tilted) > 1, `the tilted print looks different (${differ(back, tilted).toFixed(1)})`);
  await load("type=art&w=60&h=80&r=living&x=0&y=110&rot=-7");
  check(await b.ev(`${tiltField}?.value`) === "-7" || (await query()).rot === "-7", "a link with a tilt opens tilted");
}
// an art print shows its picture, not a blank or black rectangle (CON-248): close up on two
// prints, the middle of the view is the picture, so two artworks must look different there
{
  const viewBtn = (v) => `document.querySelector('.studio-panel [data-view=${JSON.stringify(v)}]')`;
  const closeUp = async (art) => {
    await load(`type=art&art=${art}&w=60&h=80&frame=oak&r=living`);
    await clickEl(tabBtn("Vue"));
    await sleep(400);
    await clickEl(viewBtn("fit"));
    await b.still();
    await b.ev("window.scrollTo(0,0)");
    await sleep(700);
    return shot(`art-${art}`, [0.42, 0.35, 0.16, 0.3]);
  };
  const boat = await closeUp("boat");
  const said = await b.ev(`[...document.querySelectorAll('dt')].find(d=>d.textContent.trim()==="Œuvre")?.nextElementSibling?.textContent.trim()`);
  check(said === "Voilier", `the order says the painting's name, not its key (Œuvre: ${said})`);
  const peony = await closeUp("peony");
  check(boat.sd > 6 && peony.sd > 6, `the print shows a picture, not one flat colour (grey spread ${boat.sd.toFixed(1)}, ${peony.sd.toFixed(1)})`);
  check(boat.mean > 30 && peony.mean > 30, `the print is not black (mean ${boat.mean.toFixed(0)}, ${peony.mean.toFixed(0)})`);
  check(differ(boat, peony) > 8, `two artworks look different on the wall (${differ(boat, peony).toFixed(1)})`);
}
// a set of mirrors: layout (row, column, grid, staggered) and the gap between them, both in the link
{
  await load("r=living&s=rect&w=50&h=60&y=90&q=3");
  await clickEl(tabBtn("Position"));
  await sleep(400);
  const top = async (name) => { await b.ev("window.scrollTo(0,0)"); await b.still(); return shot(name); };
  const row = await top("set-row");
  check(await clickEl(option("En colonne")), "a set of three has a 'column' layout");
  await b.still();
  let q = await query();
  check(q.arr === "column", `the column goes into the link (arr ${q.arr})`);
  const column = await top("set-column");
  check(differ(row, column) > 2, `the column looks different from the row (${differ(row, column).toFixed(1)})`);
  check(q.q === "3" && +q.y + 3 * 60 + 2 * 40 <= 290, `the column of three comes down to stay under the ceiling (bottom ${q.y}, ${q.q} mirrors)`);
  const gapField = `document.querySelector('.cm-input input[aria-label^="Écart"]')`;
  // typing is what is tested here, not aiming: on a phone the sticky view or the price bar can sit over the field
  check(await b.ev(`(()=>{const el=${gapField};if(!el)return false;el.scrollIntoView({block:'nearest'});el.focus();return document.activeElement===el})()`), "the gap field is there");
  await b.ev(`${gapField}.select()`);
  await b.send("Input.insertText", { text: "15" });
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(800);
  q = await query();
  check(q.gap === "15", `typing a gap of 15 cm goes into the link (gap ${q.gap})`);
  await load("r=living&s=rect&w=50&h=70&y=90&q=4&arr=grid&gap=20");
  await clickEl(tabBtn("Position"));
  await sleep(400);
  const grid = await b.ev(`document.querySelector('input[name=arr]:checked')?.parentElement.textContent.trim()`);
  check(grid === "En grille", `a link with a grid opens as a grid (${grid})`);
}
// reset puts a moved, tilted print back in its usual spot; dimensions show for a print too
{
  await load("type=art&w=60&h=80&r=living&x=120&y=150&rot=5");
  const reset = `document.querySelector('.studio-tools .tool[data-tool=reset]')`;
  check(await b.ev(`!!${reset} && !${reset}.disabled`), "a moved print has a 'put it back' button");
  await clickEl(reset, false);
  // waits for the link to change: a fixed 800 ms was too short where the page is slow (CON-281)
  await b.wait("new URLSearchParams(location.search).get('x') === '0'", 10000);
  const q = await query();
  check(q.x === "0" && q.y === "110" && !q.rot, `put it back: centred, eye level, upright (x ${q.x}, y ${q.y}, rot ${q.rot ?? 0})`);
  check(await b.ev(`${reset}.disabled`), "the button rests once the print is back");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const plain = await shot("art-plain");
  check(await clickChip("Cotes"), "a print has the dimensions toggle");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const dims = await shot("art-dims");
  check(differ(plain, dims) > 0.3, `dimensions are drawn around the print (${differ(plain, dims).toFixed(2)})`);
}
// an RGB neon runs through the colours instead of standing pink
{
  await load("type=neon&color=rgb&text=salam&r=living", { moving: true });
  await b.ev("window.scrollTo(0,0)");
  await sleep(1500);
  const a = await shot("neon-rgb-a");
  // the colour turns once every 12 s of clock time: two shots a whole turn apart show the same colour.
  // Drawn in software, the runner's frames come seconds apart, so a fixed 4 s could land on one
  // (run 9 measured 0.10). Shots at uneven steps, until one differs from the first: a sign that
  // stays one colour never does.
  let most = 0;
  for (const wait of [4000, 2500, 5500, 3000]) {
    await sleep(wait);
    const drawn = (await b.ev("window.__studioDrawn?.last ?? 0")) || 0;
    await newFrame(drawn);
    most = Math.max(most, differ(a, await shot("neon-rgb-b")));
    if (most > 0.5) break;
  }
  check(most > 0.5, `an RGB neon changes colour over time (${most.toFixed(2)})`);
}
// written on (CON-265): the words light letter by letter, so two moments of the sign differ
{
  await load("type=neon&color=pink&text=salam&fx=write&r=living", { moving: true });
  await b.ev("window.scrollTo(0,0)");
  // one writing cycle is 6.5 s and holds fully lit for 3.2 s. Drawn in software a frame can take
  // seconds, and shots at a fixed step can all land on the same moment of the cycle: so the shots
  // come at uneven steps, each after a new frame, until two of them differ (CON-281)
  const frames = [await shot("neon-write-0")];
  let most = 0;
  for (let i = 1; i < 12 && most <= 0.3; i++) {
    await sleep(700 + (i * 1100) % 2300);
    await newFrame(frames[frames.length - 1].drawn);
    const f = await shot(`neon-write-${i}`);
    most = Math.max(most, ...frames.map((g) => differ(g, f)));
    frames.push(f);
  }
  check(most > 0.3, `a written-on neon changes as it writes (${most.toFixed(2)})`);
}
// a shape beside the words (CON-266): picking one goes into the link and draws it
{
  await load("type=neon&color=pink&text=love&r=living");
  await pickMoment("night");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const plain = await shot("neon-no-shape");
  const heart = `[...document.querySelectorAll('.chip')].find(c=>c.textContent.trim()==='Cœur')`;
  check(await b.ev(`!!${heart}`), "a neon offers shapes");
  await clickEl(heart);
  await b.still();
  check((await query()).icon === "heart", `the shape goes into the link (icon ${(await query()).icon})`);
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const withHeart = await shot("neon-heart");
  check(differ(plain, withHeart) > 0.3, `the heart is drawn beside the words (${differ(plain, withHeart).toFixed(2)})`);
}
// a sign for outdoor use, seen on a façade at dusk (CON-267): a view, the link stays the same
{
  await load("type=neon&color=pink&text=Open&out=1&r=living");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const room = await shot("neon-outdoor-room");
  const before = await b.ev("location.search");
  const sw = `[...document.querySelectorAll('.chip')].find(c=>/Voir sur une façade/.test(c.textContent))`;
  check(await b.ev(`!!${sw}`), "an outdoor neon can be seen on a façade");
  await clickEl(sw);
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const street = await shot("neon-facade");
  check(differ(room, street) > 1, `the room gives way to a façade (${differ(room, street).toFixed(2)})`);
  check((await b.ev("location.search")) === before, "the façade is a view: the link stays the same");
  check(!(await b.ev(`!!document.querySelector('.studio-refine')`)), "no 'refining the room' on the façade");
}
// the light switch (CON-263): the sign shows switched off, and the link, so the order, does not change
{
  await load("type=neon&color=pink&text=salam&r=living");
  await pickMoment("night");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const lit = await shot("neon-on");
  const before = await b.ev("location.search");
  const sw = `[...document.querySelectorAll('.chip')].find(c=>/éteint/.test(c.textContent))`;
  check(await b.ev(`!!${sw}`), "a neon has a light switch");
  await clickEl(sw);
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const dark = await shot("neon-off");
  check(differ(lit, dark) > 0.5, `switched off, the sign and its glow go out (${differ(lit, dark).toFixed(2)})`);
  check((await b.ev("location.search")) === before, "the switch is a view: the link stays the same");
}
// a second colour for the next line (CON-264): the switch turns it on, it goes into the link, the sign changes
{
  await load("type=neon&color=pink&text=Bonne%0Anuit&r=living");
  await pickMoment("night");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const one = await shot("neon-one-colour");
  const two = `[...document.querySelectorAll('.chip')].find(c=>/Une autre couleur/.test(c.textContent))`;
  check(await b.ev(`!!${two}`), "a two-line neon offers a second colour");
  await clickEl(two);
  await b.still();
  check((await query()).c2 === "white", `the second colour goes into the link (c2 ${(await query()).c2})`);
  check(await b.ev(`!!document.querySelector('input[name^="ncolor2"]')`), "the next line has its own colour picker");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const both = await shot("neon-two-colours");
  check(differ(one, both) > 0.3, `the next line changes colour (${differ(one, both).toFixed(2)})`);
}
// any neon colour: a typed code goes into the link, the sign changes, the nearest real tube is named,
// and "use this tube" swaps to it; a brightness under full is kept in the link
{
  await load("type=neon&color=pink&text=salam&r=living");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const pink = await shot("neon-pink");
  const hexField = `document.querySelector('[data-neon-picker] .np-hex-field input')`;
  await b.ev(`document.querySelector('[data-neon-picker] .np-more').open=true`);
  check(await b.ev(`(()=>{const el=${hexField};if(!el)return false;el.focus();return document.activeElement===el})()`), "the neon picker has a colour code field");
  await b.ev(`${hexField}.select()`);
  await b.send("Input.insertText", { text: "#12ABEF" });
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await b.still();
  check((await query()).color === "12abef", `a typed neon colour goes into the link (color ${(await query()).color})`);
  check(await b.ev(`document.querySelector('.np-tube')?.dataset.nearest`) === "blue", "the nearest real tube is named (ice blue)");
  await b.ev("window.scrollTo(0,0)");
  await b.still();
  const blue = await shot("neon-hex");
  check(differ(pink, blue) > 0.5, `the sign takes the typed colour (${differ(pink, blue).toFixed(2)})`);
  check(await b.ev(`(()=>{const s=document.querySelector('[data-neon-picker] input[type=range]');return !!s && /Bleu glacier/.test(s.getAttribute('aria-valuetext')||'')})()`), "the hue slider says the colour and its nearest tube to screen readers");
  await b.ev(`document.querySelector('.np-tube button')?.click()`);
  await sleep(800);
  check((await query()).color === "blue", `"use this tube" picks the real tube (color ${(await query()).color})`);
  const glow = `[...document.querySelectorAll('[data-neon-picker] .slider input[type=range]')][0]`;
  await b.ev(`(()=>{const el=${glow};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'40');el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await sleep(800);
  check((await query()).glow === "40", `a dimmed sign keeps its brightness in the link (glow ${(await query()).glow})`);
}
// any wall colour: six hex digits typed in the Wall tab, carried by the link
{
  await load("r=living&s=arch&w=80&h=160&f=brass");
  await clickEl(tabBtn("Mur"));
  await sleep(400);
  const top = async (name) => { await b.ev("window.scrollTo(0,0)"); await b.still(); return shot(name); };
  const cream = await top("wall-cream");
  const hexField = `document.querySelector('.hex-input input')`;
  check(await b.ev(`(()=>{const el=${hexField};if(!el)return false;el.scrollIntoView({block:'nearest'});el.focus();return document.activeElement===el})()`), "the Wall tab has a colour code field");
  await b.ev(`${hexField}.select()`);
  await b.send("Input.insertText", { text: "#3A5F7D" });
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(800);
  const q = await query();
  check(q.c === "3a5f7d", `a typed colour code goes into the link (c ${q.c})`);
  const blue = await top("wall-blue");
  check(differ(cream, blue) > 8, `the wall takes the colour (${differ(cream, blue).toFixed(1)})`);
  await b.ev(`${hexField}.select()`);
  await b.send("Input.insertText", { text: "nope" });
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(600);
  check((await query()).c === "3a5f7d" && (await b.ev(`${hexField}.value`)) === "3a5f7d", "a bad code is put back, the wall keeps its colour");
}
// the buyer's own wall: typed in the Wall tab, it goes into the link, the room changes, and the
// mirror keeps inside it; a link with a narrow wall opens with it
{
  await load("r=living&s=arch&w=120&h=160&f=brass");
  await clickEl(tabBtn("Mur"));
  await sleep(400);
  const top = async (name) => { await b.ev("window.scrollTo(0,0)"); await b.still(); return shot(name); };
  const usual = await top("wall-600");
  const wwField = `document.querySelector('.wall-size input[aria-label^="Largeur du mur"]')`;
  check(await b.ev(`(()=>{const el=${wwField};if(!el)return false;el.scrollIntoView({block:'nearest'});el.focus();return document.activeElement===el})()`), "the Wall tab has a wall width field");
  await b.ev(`${wwField}.select()`);
  await b.send("Input.insertText", { text: "130" });
  for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await b.still();
  const q = await query();
  check(q.ww === "150" && q.wh === "300", `a typed wall width goes into the link, kept at 150 cm at least (ww ${q.ww}, wh ${q.wh})`);
  check(+q.w <= 130, `the mirror narrows to fit the wall (w ${q.w})`);
  const narrow = await top("wall-150");
  check(differ(usual, narrow) > 6, `the room changes with the wall (${differ(usual, narrow).toFixed(1)})`);
  await load("r=bedroom&ww=300&wh=240");
  await clickEl(tabBtn("Mur"));
  await sleep(400);
  check((await b.ev(`${wwField}?.value`)) === "300" && (await b.ev(`document.querySelector('.wall-size input[aria-label^="Hauteur du mur"]')?.value`)) === "240", "a link with a wall size opens with it");
}
// the floor and how furnished the room is: chips in the Wall tab, carried by the link and kept from room to room
{
  await load("r=living&s=arch&w=80&h=160&f=brass");
  await clickEl(tabBtn("Mur"));
  await sleep(400);
  const top = async (name) => { await b.ev("window.scrollTo(0,0)"); await b.still(); return shot(name); };
  const furnished = await top("decor-styled");
  check(!(await query()).dc, "a furnished room leaves the décor out of the link");
  await clickEl(option("Terrazzo"));
  await sleep(800);
  check((await query()).fl === "terrazzo", `a floor chip goes into the link (fl ${(await query()).fl})`);
  await clickEl(option("Pièce vide"));
  await b.still();
  check((await query()).dc === "bare", `the empty room goes into the link (dc ${(await query()).dc})`);
  const empty = await top("decor-bare");
  check(differ(furnished, empty) > 3, `the furniture leaves the room (${differ(furnished, empty).toFixed(1)})`);
  await clickEl(option("Habitée"));
  await b.still();
  check((await query()).dc === "lived", `the lived-in room goes into the link (dc ${(await query()).dc})`);
  await load("r=bedroom&dc=bare");
  await clickEl(tabBtn("Mur"));
  await sleep(400);
  check(await b.ev(`document.querySelector('.studio-panel input[name=decor]:checked')?.closest('.chip')?.textContent.trim()==='Pièce vide'`), "a link with dc=bare opens on the empty room");
}

const backBtn = `document.querySelector('.studio-back')`;
// every "back to the room" picture below is compared with this one, so it needs the furniture: drawn in
// software the set can take longer than 15 s to show, and a first picture of the plain room then read as a
// camera that did not come back (10 from the start, with the camera exactly where it began: CON-140)
await load("r=living&s=arch&w=80&h=160&f=brass", { max: 120_000 });
// on a small screen the first-visit tip lifts the picture above itself until the first touch: with it in the
// first picture only, a phone's "back" read 9.2 of the 9.7 allowed with the camera exactly in place
await b.ev("(()=>{const s=document.createElement('style');s.textContent='.studio-hint{display:none!important}';document.head.append(s)})()");
await landed(); await b.still();
check(await b.ev("window.__studioDrawn?.set === true"), "the room's furniture shows before its first picture");
const cameraAt = () => b.ev("window.__studioCost?.().camera");
const roomCamera = await cameraAt();
const room = await shot("closeup-room");
// the tap further on scrolls the page to the view: "back" pictures are taken from this scroll again
const roomScroll = await b.ev("scrollY");
check(!(await b.ev(`!!${backBtn}`)), "no back button in the room view");
check(await clickEl(summary("Cadre et verre")), "the frame and glass group opens with the mouse");
await b.still();
const near = await shot("closeup-brass");
check(differ(room, near) > 12, `opening frame and glass flies to the close-up (picture changes by ${differ(room, near).toFixed(1)})`);
check(await b.ev(`!!${backBtn}`), "the back button shows in the close-up");
check(await clickEl(option("Chêne clair")), "the oak frame can be picked");
await b.still();
const oak = await shot("closeup-oak");
check(differ(near, oak) > 1.5, `picking oak changes the frame in the close-up (${differ(near, oak).toFixed(1)})`);
check(differ(room, oak) > 12, `and the view stays close (${differ(room, oak).toFixed(1)} from the room)`);
// a tap on the glass swings the mirror but must not throw the camera back to the room's orbit
const v = await box();
await b.ev(`window.scrollTo(0, ${Math.max(0, v.y - 10)})`); await sleep(300);
const vt = v.y - (await b.ev("scrollY"));
for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: v.x + v.w / 2, y: vt + Math.min(v.h, h) / 2, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
// the tapped mirror swings for several seconds (lib/pendulum.ts): the view is not still, wait a fixed time
await sleep(1500);
const tapped = await shot("closeup-tapped");
check(differ(room, tapped) > 12, `a tap in the close-up keeps the close-up (${differ(room, tapped).toFixed(1)} from the room)`);
// let the swing die out before the next pictures: a mirror still moving after "back" reads as a camera
// that did not come back (the random "back to the room view" failure). The swing runs on real time
// (swingDt in lib/pendulum.ts, CON-281): about 12 s on any device, a slow software renderer included.
const settled = await b.still({ max: 60000 });
console.log(`(the tapped mirror came to rest after ${(settled / 1000).toFixed(1)} s)`);
// the button sits on the view, which is always on screen: no scrolling to reach it
const drawnBefore = await b.ev("window.__studioDrawn?.last ?? 0");
check(await clickEl(backBtn, false), "the back button can be clicked");
// the view has been still for a while (the swing died out), so `still` alone can return before the
// flight back has drawn its first frame: where a frame takes a second (software drawing on the CI
// runner) the picture was then taken mid-flight, 11 from the start instead of under 1 (CON-140)
for (let t = 0; t < 10000 && (await b.ev("window.__studioDrawn?.last ?? 0")) <= drawnBefore; t += 100) await sleep(100);
await landed(); await b.still();
await b.ev(`window.scrollTo(0, ${roomScroll})`); await sleep(300);
const home = await shot("closeup-home");
// the camera itself, not only the picture: a view that stops a little short looks almost the same
const homeCamera = await cameraAt();
const short = roomCamera && homeCamera ? Math.hypot(...roomCamera.map((v, i) => v - homeCamera[i])) : Infinity;
check(short < 0.01, `the camera is back where it started (${(short * 100).toFixed(1)} cm away)`);
check(differ(room, home) < differ(room, near) / 4, `back to the room view (${differ(room, home).toFixed(1)} from where it started)`);
check(!(await b.ev(`!!${backBtn}`)), "the back button goes away");
// lighting zooms too; going to the Position tab brings the room back
await clickEl(summary("Éclairage"));
await b.still();
const lightNear = await shot("closeup-light");
check(differ(home, lightNear) > 12, `opening lighting flies to the close-up (${differ(home, lightNear).toFixed(1)})`);
check(await clickEl(tabBtn("Position")), "the Position tab opens with the mouse");
await b.still();
// compare the same part of the view: the tab click scrolled the page, and a sticky view scrolled
// under the header shows less of its top, which reads as a camera that moved (as before "back" above)
// the position step picks the mirror up (CON-421): put it down, or its outline is part of the picture
await b.ev("document.querySelector('[data-move-done]')?.click()"); await landed(); await b.still();
await b.ev(`window.scrollTo(0, ${roomScroll})`); await sleep(300);
const home2 = await shot("closeup-home2");
check(differ(home, home2) < differ(home, lightNear) / 4, `opening position brings the room back (${differ(home, home2).toFixed(1)})`);
// another kind of piece taken from the close-up, then the mirror again: the room view is back
// (the close-up used to stay put, with the orbit held off, until the page was loaded again)
{
  const kindLabel = (t) => `[...document.querySelectorAll('label')].find((l) => l.textContent.trim() === ${JSON.stringify(t)})`;
  await clickEl(tabBtn("Modèle"));
  // the lighting group stays open from before; picking in it is what flies to the close-up
  if (!(await b.ev(`!!${summary("Éclairage")}?.parentElement.open`))) await clickEl(summary("Éclairage"));
  await clickEl(option("En façade"));
  await b.still();
  const lightAgain = await shot("closeup-light2");
  check(differ(home2, lightAgain) > 12, `lighting flies to the close-up again (${differ(home2, lightAgain).toFixed(1)})`);
  check(await clickEl(kindLabel("Néon")), "the neon can be picked from the close-up");
  await b.still();
  check(await clickEl(kindLabel("Miroir")), "and the mirror again");
  await b.still();
  await b.ev(`window.scrollTo(0, ${roomScroll})`); await sleep(300);
  const home3 = await shot("closeup-home3");
  check(differ(home2, home3) < differ(home2, lightAgain) / 4, `leaving the close-up for another piece brings the room back (${differ(home2, home3).toFixed(1)})`);
}

// the real finishes arrive in the background, every file of them, and nothing fails
const files = ["oak-color", "oak-rough", "oak-normal", "walnut-color", "walnut-rough", "walnut-normal", "brushed-rough", "brushed-normal"].map((f) => `${f}.webp`).concat("studio.hdr");
const got = await b.ev(`performance.getEntriesByType('resource').filter(e=>e.name.includes('/materials/')&&(e.responseStatus??200)===200).map(e=>e.name.split('/').pop())`);
const missing = files.filter((f) => !got.includes(f));
check(missing.length === 0, `the real finishes load (${missing.length ? `missing ${missing.join(", ")}` : `${files.length} files`})`);

// on a phone the panel is a bottom sheet: a tap on its bar opens it further, a drag down
// brings it back, and the 3D view takes the room the sheet leaves
if (w < 900) {
  await load("r=living&s=arch&w=80&h=160");
  await b.ev("window.scrollTo(0,0)"); await sleep(600);
  const size = () => b.ev(`JSON.stringify({s: document.querySelector('.studio').dataset.sheet, p: Math.round(document.querySelector('.studio-panel').getBoundingClientRect().height), v: Math.round(document.querySelector('.studio-view canvas')?.getBoundingClientRect().height || 0)})`).then(JSON.parse);
  const s0 = await size();
  check(s0.s === "half" && s0.p > 300, `the panel opens as a half-height sheet (${s0.p} px)`);
  const hb = await b.ev(`(()=>{const r=document.querySelector('[data-sheet-handle]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await mouse("mousePressed", hb.x, hb.y); await mouse("mouseReleased", hb.x, hb.y, 0);
  // the sheet animates open: on the CI runner a fixed 700 ms read it before it had grown (386 px, CON-140)
  await b.wait(`document.querySelector('.studio')?.dataset.sheet === 'full' && document.querySelector('.studio-panel').getBoundingClientRect().height > ${s0.p + 200}`, 10000);
  const s1 = await size();
  check(s1.s === "full" && s1.p > s0.p + 200, `a tap on the bar opens the sheet to full height (${s1.p} px)`);
  const hb2 = await b.ev(`(()=>{const r=document.querySelector('[data-sheet-handle]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await mouse("mousePressed", hb2.x, hb2.y);
  for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", hb2.x, hb2.y + i * 20); await sleep(30); }
  await mouse("mouseReleased", hb2.x, hb2.y + 200, 0); await sleep(700);
  const s2 = await size();
  check(s2.s === "half", `dragging the bar down brings the sheet back to half (${s2.s})`);
  await b.ev(`document.querySelector('[data-sheet-handle]').focus()`);
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 });
  // the 3D view takes the room the sheet gives back once it has resized, later on a busy runner (CON-281)
  await b.wait(`document.querySelector('.studio')?.dataset.sheet === 'peek' && (document.querySelector('.studio-view canvas')?.getBoundingClientRect().height || 0) > ${s2.v + 100}`, 10000);
  const s3 = await size();
  check(s3.s === "peek" && s3.v > s2.v + 100, `with the sheet low the 3D view grows (${s2.v} to ${s3.v} px)`);
  await b.ev(`document.querySelectorAll('.tab')[2]?.click()`); await sleep(500);
  check((await size()).s === "half", "picking a step opens a low sheet again");
}

// the graphics context is lost: a flat drawing of the wall stands in, and a button brings the 3D view back
{
  const before = b.errors.length;
  await load("r=living&s=arch&w=80&h=160&f=brass");
  await b.ev("window.scrollTo(0,0)");
  await sleep(800);
  const lost = await b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');const gl=c&&(c.getContext('webgl2')||c.getContext('webgl'));const x=gl&&gl.getExtension('WEBGL_lose_context');if(!x)return false;x.loseContext();return true})()`);
  await sleep(800);
  if (lost) {
    check(await b.ev(`!!document.querySelector('.studio-view [data-flat] svg path') && !document.querySelector('.studio-view canvas')`), "a lost 3D view gives way to the flat drawing of the wall and the mirror");
    // no canvas to measure here: keep the whole page for a look by eye
    const flat = await b.send("Page.captureScreenshot", { format: "png" });
    if (shots && flat?.data) writeFileSync(join(shots, `flat-${w}.png`), Buffer.from(flat.data, "base64"));
    const retry = `document.querySelector('.studio-retry')`;
    check(await clickEl(retry, false), "a button offers to start the 3D view again");
    // the 3D view starts again from nothing: wait for it, a fixed 2.5 s was too short 1 time in 10 (CON-140)
    // (R3F keeps the fallback inside <canvas> as hidden content, so only a drawing outside it counts)
    check(await b.wait(`!!document.querySelector('.studio-view canvas') && [...document.querySelectorAll('.studio-view [data-flat]')].every((e) => e.closest('canvas'))`, 20000), "the 3D view comes back");
  } else check(false, "the test browser can lose the graphics context");
  // three.js reports the lost context in the console: that one is expected
  b.errors.splice(before);
}

check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

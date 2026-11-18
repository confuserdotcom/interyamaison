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
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H;
const rooms = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"];
const { check, done } = checker();
const b = await open(w, h);
if (shots) mkdirSync(shots, { recursive: true });

/** grey-level spread of a PNG, through ffmpeg: 0 means one flat colour */
function spread(png, crop) {
  const vf = crop ? `crop=iw*${crop[2]}:ih*${crop[3]}:iw*${crop[0]}:ih*${crop[1]},scale=32:-1` : "scale=160:-1";
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: png });
  let sum = 0, sq = 0;
  for (const v of raw) { sum += v; sq += v * v; }
  const n = raw.length, mean = sum / n;
  return { sd: Math.sqrt(sq / n - mean * mean), mean };
}

const box = () => b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');if(!c)return null;const r=c.getBoundingClientRect();return {x:r.left,y:r.top+scrollY,w:r.width,h:r.height}})()`);
async function shot(name, crop) {
  const r = await box();
  await b.ev(`window.scrollTo(0, ${Math.max(0, r.y - 10)})`); await sleep(400);
  const vis = await box();
  let res;
  // headless Chrome sometimes refuses a capture while the GPU is busy: try again
  for (let i = 0; i < 4 && !res?.data; i++) {
    if (i) await sleep(800);
    res = await b.send("Page.captureScreenshot", { format: "png", clip: { x: vis.x, y: vis.y - (await b.ev("scrollY")), width: vis.w, height: Math.min(vis.h, h), scale: 1 } });
  }
  if (!res?.data) throw new Error(`could not capture ${name}: ${JSON.stringify({ vis, sy: await b.ev("scrollY") })}`);
  const png = Buffer.from(res.data, "base64");
  if (shots) writeFileSync(join(shots, `${name}-${w}.png`), png);
  return spread(png, crop);
}
const query = () => b.ev(`Object.fromEntries(new URLSearchParams(location.search))`);

for (const room of rooms) {
  await b.go(`${base}/fr/configurateur?r=${room}&fresh=1`);
  // the scene is loaded on demand: wait until the canvas exists and has drawn
  for (let i = 0; i < 40 && !(await box()); i++) await sleep(250);
  await sleep(2500);
  const r = await box();
  check(!!r && r.w > 200 && r.h > 200, `${room}: canvas is on the page (${r && Math.round(r.w)}x${r && Math.round(r.h)})`);
  const s = await shot(room);
  check(s.sd > 8, `${room}: the picture has detail (grey spread ${s.sd.toFixed(1)})`);
  check(s.mean > 40 && s.mean < 235, `${room}: neither black nor blown out (mean ${s.mean.toFixed(0)})`);
}

async function load(q) {
  await b.go(`${base}/fr/configurateur?${q}&fresh=1`);
  for (let i = 0; i < 40 && !(await box()); i++) await sleep(250);
  await sleep(2500);
}
/** clicks a quick-bar chip by its label, with the mouse, as a person would */
async function clickChip(label) {
  const at = await b.ev(`(()=>{const el=[...document.querySelectorAll('.studio-quick .chip')].find(c=>c.textContent.includes(${JSON.stringify(label)}));if(!el)return null;const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  if (!at) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  await sleep(1200);
  return true;
}

// the back LED really lights the wall beside the mirror, in the evening most of all
// (a strip of wall just right of an 80 x 160 arch, measured on the screenshot)
// on a phone the camera frames the mirror differently, so the strip moves
const besideMirror = w < 600 ? [0.635, 0.3, 0.03, 0.15] : [0.605, 0.32, 0.03, 0.12];
const spec = "r=living&s=arch&w=80&h=160";
await load(`${spec}&l=none`);
const dark = await shot("led-none", besideMirror);
await load(`${spec}&l=back&k=warm`);
const lit = await shot("led-back", besideMirror);
// in daylight a back light is faint, as in a real room: it only has to show
check(lit.mean > dark.mean + 1, `back LED brightens the wall beside the mirror, faintly by day (${dark.mean.toFixed(0)} to ${lit.mean.toFixed(0)})`);
check(await clickChip("soir"), "the evening chip is there and clickable");
const eveningLit = await shot("led-back-evening", besideMirror);
await load(`${spec}&l=none`);
await clickChip("soir");
const eveningDark = await shot("led-none-evening", besideMirror);
check(eveningLit.mean > eveningDark.mean + 8, `in the evening the LED glow stands out more (${eveningDark.mean.toFixed(0)} to ${eveningLit.mean.toFixed(0)})`);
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
// the mirror hangs in the middle of the wall, a little above the centre of the view
const mx = r.x + r.w * 0.5, my = top + r.h * 0.42;
const before = await query();
const mouse = (type, x, y, buttons = 1) => b.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
await mouse("mousePressed", mx, my);
for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", mx + i * 8, my); await sleep(30); }
await mouse("mouseReleased", mx + 96, my, 0);
await sleep(600);
const after = await query();
check(+after.x > +before.x, `dragging the mirror right moves it right (x ${before.x} to ${after.x})`);

// dragging the empty floor turns the room instead, and leaves the mirror where it is
const s1 = await shot("orbit-before");
// low on the left: empty wall and floor, clear of the buttons along the bottom edge
const fx = r.x + r.w * 0.12, fy = top + Math.min(r.h, h) * 0.72;
await mouse("mousePressed", fx, fy);
for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", fx + i * 12, fy); await sleep(30); }
await mouse("mouseReleased", fx + 144, fy, 0);
await sleep(900);
const s2 = await shot("orbit-after");
const still = await query();
check(still.x === after.x && still.y === after.y, "turning the room does not move the mirror");
check(Math.abs(s1.mean - s2.mean) > 0.3 || Math.abs(s1.sd - s2.sd) > 0.3, "turning the room changes the view");

check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

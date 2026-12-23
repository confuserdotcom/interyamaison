// Browser test for "your wall size": the two fields in "Le lieu" are typed
// into with the keyboard, the link carries the wall, the mirror's limits
// follow it, and every room draws on a narrow 150 x 220 wall and a wide
// 800 x 400 one. Needs a running build, then:
//   node scripts/e2e/wall-size.mjs http://localhost:3112 1440 900 [shots-dir]
//   node scripts/e2e/wall-size.mjs http://localhost:3112 390 844 [shots-dir]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = +W, h = +H;
const { check, done } = checker();
if (shots) mkdirSync(shots, { recursive: true });
const b = await open(w, h);

const rooms = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"];
const field = (label) => `[...document.querySelectorAll('.wall-size .slider')].find(l=>l.textContent.includes(${JSON.stringify(label)}))?.querySelector('.cm-input input')`;
const query = () => b.ev(`Object.fromEntries(new URLSearchParams(location.search))`);
const canvasBox = () => b.ev(`(()=>{const c=document.querySelector('.studio-view canvas');if(!c)return null;const r=c.getBoundingClientRect();const t=Math.max(0,r.top),bt=Math.min(innerHeight,r.bottom);return {x:Math.round(r.left),y:Math.round(t),w:Math.floor(r.width/2)*2,h:Math.floor((bt-t)/2)*2}})()`);

/** grey mean and spread of the view on screen */
async function shot(name) {
  await sleep(300);
  let res;
  for (let i = 0; i < 4 && !res?.data; i++) { if (i) await sleep(800); res = await b.send("Page.captureScreenshot", { format: "png" }); }
  const at = await canvasBox();
  const png = Buffer.from(res.data, "base64");
  if (shots) writeFileSync(join(shots, `${name}-${w}.png`), png);
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-vf", `crop=${at.w}:${at.h}:${at.x}:${at.y},scale=160:100`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { input: png });
  let sum = 0, sq = 0;
  for (const v of raw) { sum += v; sq += v * v; }
  const mean = sum / raw.length;
  return { mean, sd: Math.sqrt(sq / raw.length - mean * mean) };
}

async function load(q) {
  await b.go(`${base}/fr/configurateur?${q}`);
  for (let i = 0; i < 40 && !(await canvasBox()); i++) await sleep(250);
  await sleep(2500);
  // the wall's size sits in the "Mur" step
  await b.ev(`[...document.querySelectorAll('.studio-panel [role=tab]')].find(s=>s.textContent.includes("Mur"))?.click()`);
  await sleep(400);
}

/** a person clicks in the field, selects what is there, types and leaves it with Tab or Enter */
async function typeIn(label, text, leave = "Tab") {
  // on a phone the view stays stuck at the top: bring the field into the part of the screen below it
  // (the page scrolls smoothly: wait for it to stop before aiming). On a desktop the panel scrolls
  // on its own and the wall's size sits below the floor and décor choices: bring it up there first
  if (!(await b.ev(`(()=>{const e=${field(label)};if(!e)return false;e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();scrollTo({top:scrollY+r.bottom-innerHeight+140,behavior:'instant'});return true})()`))) return false;
  await sleep(500);
  const box = await b.ev(`(()=>{const e=${field(label)};const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)===e}})()`);
  if (!box || !box.hit) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  await sleep(150);
  // select all with the keyboard, as a person would
  const mod = process.platform === "darwin" ? 4 : 2;
  for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: mod, commands: type === "keyDown" ? ["selectAll"] : [] });
  for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 });
  for (const ch of text) { await b.send("Input.insertText", { text: ch }); await sleep(40); }
  await sleep(200);
  if (leave) await b.key(leave);
  await sleep(600);
  return true;
}
const valueOf = (label) => b.ev(`${field(label)}?.value`);
const sliderMax = (label) => b.ev(`[...document.querySelectorAll('.slider')].find(l=>l.textContent.startsWith(${JSON.stringify(label)}))?.querySelector('input')?.max`);

// ── typing the wall in ──
await load("r=living&w=140&h=200&q=3&fresh=1");
check(await b.ev(`!!${field("Largeur")} && !!${field("Hauteur du mur")}`), "the place group shows the wall's width and height fields");
check((await valueOf("Largeur")) === "600" && (await valueOf("Hauteur du mur")) === "300", "they start at today's 600 x 300");
const before = await shot("wall-600x300");

// part way through typing, nothing is pulled up yet
check(await typeIn("Largeur", "15", null), "the width field is in view and takes the click");
check((await valueOf("Largeur")) === "15", "while typing, the field keeps what is typed (15 on the way to 150)");
await b.send("Input.insertText", { text: "0" });
await b.key("Tab");
// the link follows a moment later, longer on a busy runner (CON-281)
await b.wait("new URLSearchParams(location.search).get('ww') === '150'", 10000);
let q = await query();
check(q.ww === "150", `leaving the field puts the width in the link (ww=${q.ww})`);
check(+q.w <= 130 && q.q === "1", `the mirror shrinks to fit the narrow wall, one in the row (w=${q.w}, q=${q.q})`);
check(+(await sliderMax("Largeur")) <= 130, `the width slider now stops at what the wall takes (${await sliderMax("Largeur")})`);

check(await typeIn("Hauteur du mur", "220", "Enter"), "the height field can be typed in");
await b.wait("new URLSearchParams(location.search).get('wh') === '220'", 10000);
q = await query();
check(q.wh === "220", `Enter puts the height in the link (wh=${q.wh})`);
check(+q.y + +q.h <= 210, `the mirror stays under the ceiling (top at ${+q.y + +q.h} cm)`);
const narrow = await shot("wall-150x220-typed");
check(Math.abs(narrow.mean - before.mean) > 1 || Math.abs(narrow.sd - before.sd) > 1, "the room on screen changes with the wall");
check(narrow.sd > 8 && narrow.mean > 40 && narrow.mean < 235, `the narrow room still draws (mean ${narrow.mean.toFixed(0)}, spread ${narrow.sd.toFixed(1)})`);

// out of range is held within it, and the field says so
await typeIn("Largeur", "9000");
check((await valueOf("Largeur")) === "800" && (await query()).ww === "800", "9000 cm is held at the longest wall, 800");
await typeIn("Hauteur du mur", "12");
check((await valueOf("Hauteur du mur")) === "200" && (await query()).wh === "200", "12 cm is held at the lowest ceiling, 200");
await typeIn("Largeur", "");
check((await valueOf("Largeur")) === "800", "an emptied field goes back to what it was");

// the link opens the same wall again
await load("ww=250&wh=240&fresh=1");
check((await valueOf("Largeur")) === "250" && (await valueOf("Hauteur du mur")) === "240", "a link with ww and wh opens on that wall");
await load("fresh=1");
q = await query();
check(!("ww" in q) && !("wh" in q), "today's wall keeps links as they were, without ww or wh");

// ── every room on a narrow and a wide wall ──
for (const [ww, wh] of [[150, 220], [800, 400]]) {
  for (const room of rooms) {
    await load(`r=${room}&ww=${ww}&wh=${wh}&w=140&h=200&q=4&fresh=1`);
    const s = await shot(`room-${room}-${ww}x${wh}`);
    check(s.sd > 6 && s.mean > 40 && s.mean < 235, `${room} on a ${ww} x ${wh} wall draws (mean ${s.mean.toFixed(0)}, spread ${s.sd.toFixed(1)})`);
    const p = await query();
    const top = +p.y + +p.h, row = +p.q * +p.w + (+p.q - 1) * 40;
    check(top <= wh - 10 && row <= ww - 20, `${room}: the mirror fits the ${ww} x ${wh} wall (row ${row} cm, top ${top} cm)`);
  }
}

check(b.errors.length === 0, `no errors in the console${b.errors.length ? ` (${b.errors[0]})` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

// Browser test for several pieces on one wall in the 3D studio (CON-32). Needs Google Chrome,
// ffmpeg and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/several.mjs http://localhost:3112 1440 900 [shots-dir] [fr|en]
//   node scripts/e2e/several.mjs http://localhost:3112 390 844 [shots-dir] [fr|en]
// Acts like a visitor, with the mouse and the keyboard: adds a neon beside a mirror, pushes it
// into the mirror with the arrow keys (it stops at the edge), picks the mirror back from the
// list with the keyboard, reloads the link, fills the wall to its limit, undoes, removes, and
// puts the whole wall in the cart: one line per piece, each priced as the summary showed it.
// Then a neon (CON-300) and a mirror (CON-305) on a wood wall, a set of mirrors taken apart (CON-301) and the far end of
// the zoom (CON-302).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots, langArg] = process.argv.slice(2);
const w = +W, h = +H;
const lang = langArg === "en" || langArg === "fr" ? langArg : w < 700 ? "en" : "fr";
const { check, done } = checker();
const b = await open(w, h);
if (shots) mkdirSync(shots, { recursive: true });

const canvas = `document.querySelector('.studio-view canvas')`;
async function shot(name) {
  await sleep(400);
  const res = await b.send("Page.captureScreenshot", { format: "png" });
  if (shots && res?.data) writeFileSync(join(shots, `several-${name}-${w}-${lang}.png`), Buffer.from(res.data, "base64"));
  return res?.data;
}
async function press(at) {
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
}
/** clicks, with the mouse, the element an expression finds, once scrolled into view, only if nothing covers it */
async function clickEl(expr) {
  await b.unfold(expr);
  // instant: the site scrolls smoothly, and on a slow machine a smooth scroll is still under way
  // when the button is looked for, so it is off the screen and "covered by nothing" (CON-256)
  const look = `(()=>{const el=${expr};if(!el)return {miss:'not found'};el.scrollIntoView({block:'center',behavior:'instant'});const r=el.getBoundingClientRect();const x=r.left+Math.min(r.width/2,60),y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return hit&&el.contains(hit)?{x,y}:{miss:'covered by '+(hit?hit.outerHTML.slice(0,120):'nothing')}})()`;
  let at = await b.ev(look);
  for (let t = 0; at?.miss && t < 10; t++) { await sleep(500); at = await b.ev(look); }
  if (at?.miss) { console.log(`  (${expr}: ${at.miss})`); return false; }
  // on a slow machine the panel can still slide between the press and the release, and the button gets no click.
  // So the button itself says whether it was clicked: only a click that never reached it is made again. One that
  // did reach it is never repeated, so a button that does nothing still fails the test (CON-457)
  for (let n = 1; n <= 3; n++) {
    await b.ev(`(()=>{const el=${expr};window.__clicked=false;el?.addEventListener('click',()=>{window.__clicked=true},{once:true,capture:true})})()`);
    await press(at);
    await sleep(500);
    if (await b.ev(`window.__clicked!==false`)) return true;
    console.log(`  (click ${n} never reached ${expr}, pressed at ${Math.round(at.x)}, ${Math.round(at.y)})`);
    await sleep(1000);
    at = await b.ev(look);
    if (at?.miss) { console.log(`  (${expr}: ${at.miss})`); return false; }
  }
  return false;
}
const CODES = { ArrowLeft: 37, ArrowRight: 39, Enter: 13, z: 90 };
async function key(k, mods = 0) {
  // Enter needs its text, or the browser does not press the focused button
  for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, windowsVirtualKeyCode: CODES[k], modifiers: mods, ...(k === "Enter" && type === "keyDown" ? { text: "\r" } : {}) });
}
const count = () => b.ev(`+document.querySelector('[data-wall-pieces]')?.dataset.wallPieces`);
/** waits (up to 5 s: CI is slower) until the wall holds `n` pieces; true when it does */
const holds = (n) => b.wait(`+document.querySelector('[data-wall-pieces]')?.dataset.wallPieces === ${n}`, 5000);
const address = () => b.ev(`location.search`);
const query = async () => new URLSearchParams(await address());
const pressed = () => b.ev(`[...document.querySelectorAll('.onwall-piece')].findIndex(x=>x.getAttribute('aria-pressed')==='true')`);
const kindOn = () => b.ev(`[...document.querySelectorAll('.kind-switch input')].findIndex(i=>i.checked)`);
const prices = () => b.ev(`({all:+document.querySelector('[data-price]').dataset.price,lines:[...document.querySelectorAll('[data-line-price]')].map(d=>+d.dataset.linePrice)})`);
/**
 * Each change rewrites the address. That must never replay the page transition, which fades the whole
 * page for half a second and swallows the next click (CON-268). Counts its animations until read.
 */
const watchPageVT = () => b.ev(`(()=>{window.__pageVT=0;setInterval(()=>{window.__pageVT=Math.max(window.__pageVT,document.getAnimations().filter(a=>String(a.effect?.pseudoElement).includes('view-transition')).length)},16)})()`);
let pageVT = 0;
const readPageVT = async () => { pageVT = Math.max(pageVT, (await b.ev(`window.__pageVT`)) ?? 0); };
/** waits (up to 5 s) until the address has this in it: a slow machine writes it later than `settle` */
const says = (text) => b.wait(`location.search.includes(${JSON.stringify(text)})`, 5000);
const settle = () => sleep(700); // the address is written 120 ms after the last change; undo steps settle at 400 ms
/**
 * opens "Add a piece" until its chips show. On a slow machine (CI) a click right after a page load can land
 * before React is listening and the menu stays shut: wait for the chips, and open again once if they never came.
 */
async function openAdd() {
  const chips = `!!document.querySelector('[data-add]:not([data-add-open])')`;
  for (let i = 0; i < 2; i++) {
    if (!(await b.ev(chips))) await clickEl(`document.querySelector('[data-add-open]')`);
    if (await b.wait(chips, 5000)) return true;
  }
  console.log("  (the 'Add a piece' choices never showed)");
  return false;
}
const addPiece = async (kind) => (await openAdd()) && clickEl(`document.querySelector('[data-add=${JSON.stringify(kind)}]')`);

await b.go(`${base}/${lang}/configurateur?r=living&s=arch&w=80&h=160&f=brass&y=100&fresh=1`);
for (let i = 0; i < 40 && !(await b.ev(`!!${canvas}`)); i++) await sleep(250);
await sleep(2500);
await b.ev(`localStorage.removeItem('interya-cart-v1')`);
await watchPageVT();

// alone on the wall: no list, one way to add
check((await count()) === 1, "one piece on the wall to start with");
check(!(await b.ev(`!!document.querySelector('.onwall-list')`)), "no list while the mirror is alone");
check(!(await b.ev(`!!document.querySelector('[data-line-price]')`)), "one price, as before");

// add a neon: it comes in hand, beside the mirror, not over it
check(await clickEl(`document.querySelector('[data-add-open]')`), "'Add a piece' opens with the mouse");
check(await clickEl(`document.querySelector('[data-add="neon"]')`), "the neon can be picked");
await settle();
check(await holds(2), `two pieces on the wall (${await count()})`);
check((await pressed()) === 1, "the new neon is the piece in hand");
check((await kindOn()) === 1, "the type switch speaks of the piece in hand: the neon");
let q = await query();
check(q.get("type") === "neon" && q.getAll("more").length === 1 && new URLSearchParams(q.get("more")).get("s") === "arch", `the address holds the neon, then the mirror in more= (${q})`);
const mirrorRight = 0 + 40; // the arch, 80 cm wide, centred
const neonW = +q.get("w");
check(+q.get("x") - neonW / 2 >= mirrorRight, `the neon starts beside the mirror, not over it (x=${q.get("x")}, w=${neonW})`);
let p = await prices();
check(p.lines.length === 2 && p.all === p.lines[0] + p.lines[1], `the price is the sum of the two pieces' prices (${p.all} = ${p.lines.join(" + ")})`);
await shot("added");

// the arrow keys push the neon into the mirror: it stops at the mirror's edge
await b.ev(`document.querySelector('.studio-view').focus()`);
for (let i = 0; i < 25; i++) { await key("ArrowLeft", 8); await sleep(40); }
await settle();
q = await query();
check(+q.get("x") - neonW / 2 === mirrorRight + 5, `pushed left, the neon stops 5 cm from the mirror (left edge ${+q.get("x") - neonW / 2}, mirror's right edge ${mirrorRight})`);
check(new URLSearchParams(q.get("more")).get("x") === "0", "the mirror did not move");

// the keyboard picks the mirror back from the list
await b.ev(`document.querySelectorAll('.onwall-piece')[0].focus()`);
await key("Enter");
await settle();
check((await pressed()) === 0 && (await kindOn()) === 0, "Enter on the mirror in the list puts it in hand");
q = await query();
check(!q.has("type") && q.get("s") === "arch" && new URLSearchParams(q.get("more")).get("type") === "neon", `the mirror leads the address now, the neon in more= (${q})`);
check(await b.ev(`document.activeElement?.classList.contains('onwall-piece')`), "focus stays in the list");

// the link opens the same wall
const link = await address();
await readPageVT();
await b.go(`${base}/${lang}/configurateur${link}`);
for (let i = 0; i < 40 && !(await b.ev(`!!${canvas}`)); i++) await sleep(250);
await sleep(1500);
check((await count()) === 2 && (await address()) === link, "the link opens both pieces, the same address back");
await watchPageVT();

// fill the wall: four at most, one mirror; the extra kinds are gone from the choice
check(await b.wait(`!!document.querySelector('[data-add-open]')`, 5000), "'Add a piece' is there after the reload");
check(await openAdd(), "'Add a piece' opens again");
check(await b.ev(`!!document.querySelector('[data-add="mirror"]')`), "a second mirror on offer (CON-301)");
check(await clickEl(`document.querySelector('[data-add="art"]')`), "an art print added");
await settle();
check(await addPiece("wallpaper"), "wallpaper added");
await settle();
check(await holds(4), `four pieces on the wall (${await count()})`);
check(await openAdd(), "the wall is full but for mirrors");
check((await b.ev(`[...document.querySelectorAll('[data-add]')].map(x=>x.dataset.add).join()`)) === "mirror", "only another mirror is on offer, the mirrors counting as one piece");
await shot("full");

// undo takes the last one off again, redo puts it back
await b.ev(`document.body.focus()`);
await key("z", process.platform === "darwin" ? 4 : 2);
await settle();
check(await holds(3), `undo takes the wallpaper off (${await count()})`);
await key("z", (process.platform === "darwin" ? 4 : 2) | 8);
await settle();
check(await holds(4), `redo puts it back (${await count()})`);

// remove the wallpaper (the piece in hand): the one before it comes to hand
check(await clickEl(`document.querySelector('[data-remove="3"]')`), "the remove button takes a piece off");
await settle();
check((await holds(3)) && (await pressed()) === 2, `three left, the art print in hand (${await count()}, in hand ${await pressed()})`);

// the whole wall into the cart: one line per piece, each at the price the summary showed
p = await prices();
check(p.lines.length === 3 && p.all === p.lines.reduce((a, c) => a + c, 0), `three prices, and their sum (${p.lines.join(" + ")} = ${p.all})`);
check(await clickEl(`document.querySelector('.studio-actions .btn--secondary')`), "'Add to my order' with the mouse");
await sleep(600);
const cart = await b.ev(`JSON.parse(localStorage.getItem('interya-cart-v1')||'[]')`);
const items = Array.isArray(cart) ? cart : cart.lines ?? [];
check(items.length === 3, `three lines in the cart (${items.length})`);
check(JSON.stringify(items.map((l) => l.config?.type).sort()) === JSON.stringify(["art", "mirror", "neon"]), `one line per kind: ${items.map((l) => l.config?.type).join(", ")}`);
const cartSum = items.reduce((a, l) => a + l.unit * l.qty, 0);
check(cartSum === p.all, `the cart adds up to the price shown (${cartSum} = ${p.all})`);
await b.ev(`localStorage.removeItem('interya-cart-v1')`);
await shot("three");

// phone: the list and its buttons are big enough to touch
const small = await b.ev(`[...document.querySelectorAll('.onwall-piece,.onwall-remove')].filter(e=>e.getBoundingClientRect().height<44||e.getBoundingClientRect().width<44).length`);
check(small === 0, `every button in the list is at least 44 px (${small} too small)`);
const over = await b.ev(`document.documentElement.scrollWidth>innerWidth`);
check(!over, "nothing runs off the side of the page");

// ── a neon on a wood wall (CON-300) ──
const openWall = async (q) => {
  await readPageVT();
  await b.go(`${base}/${lang}/configurateur?${q}`);
  for (let i = 0; i < 40 && !(await b.ev(`!!${canvas}`)); i++) await sleep(250);
  await sleep(2500);
  await watchPageVT();
};
const WOOD = "type=wood&style=slats&wood=walnut&w=240&h=250&x=0&y=0";
await openWall(`${WOOD}&r=living&fresh=1`);
check(await addPiece("neon"), "a neon added to a wall with a wood wall on it");
await says("more=type%3Dwood");
q = await query();
const wood = new URLSearchParams(q.get("more"));
check(q.get("type") === "neon" && wood.get("type") === "wood" && Math.abs(+q.get("x") - +wood.get("x")) + +q.get("w") / 2 <= +wood.get("w") / 2, `the neon comes on the wood, not beside it (neon x=${q.get("x")}, wood x=${wood.get("x")})`);
const was = +q.get("x");
await b.ev(`document.querySelector('.studio-view').focus()`);
for (let i = 0; i < 4; i++) { await key("ArrowLeft", 8); await sleep(40); }
await says(`&x=${was - 40}&`);
q = await query();
check(+q.get("x") === was - 40, `it moves freely over the wood (${was} to ${q.get("x")})`);
p = await prices();
check(p.lines.length === 2 && p.all === p.lines[0] + p.lines[1], `both are priced (${p.lines.join(" + ")} = ${p.all})`);
await shot("neon-on-wood");
const stacked = await address();
await openWall(stacked.slice(1));
check((await address()) === stacked, "the link opens the neon on the wood again, where it was");
// a tap on the sign, while the wood is in hand, takes the sign
await clickEl(`document.querySelectorAll('.onwall-piece')[1]`);
await settle();
check((await kindOn()) === 3, "the wood wall can be taken in hand from the list");
check((await query()).get("type") === "wood" && new URLSearchParams((await query()).get("more")).get("x") === q.get("x"), "the neon stays on it");

// ── a mirror on a wood wall (CON-305) ──
await openWall(`${WOOD}&r=living&fresh=1`);
check(await addPiece("mirror"), "a mirror added to a wall with a wood wall on it");
await says("more=type%3Dwood");
q = await query();
check(q.get("s") !== null && Math.abs(+q.get("x")) + +q.get("w") / 2 <= 120, `the mirror comes on the wood, not beside it (x=${q.get("x")}, w=${q.get("w")})`);
const onWood = await address();
await openWall(onWood.slice(1));
check((await address()) === onWood, "the link opens the mirror on the wood again, where it was");
check(await addPiece("neon"), "a neon added as well");
await says("type=neon");
q = await query();
const glass = q.getAll("more").map((m) => new URLSearchParams(m)).find((m) => m.has("s"));
check(Math.abs(+q.get("x") - +glass.get("x")) >= (+q.get("w") + +glass.get("w")) / 2 || +q.get("y") >= +glass.get("y") + +glass.get("h") || +q.get("y") + 30 <= +glass.get("y"), `the neon keeps clear of the mirror (neon ${q.get("x")}, ${q.get("y")}; mirror ${glass.get("x")}, ${glass.get("y")})`);
p = await prices();
check(p.lines.length === 3 && p.all === p.lines.reduce((x, y) => x + y, 0), `all three are priced (${p.lines.join(" + ")} = ${p.all})`);
await shot("mirror-on-wood");

// ── a set taken apart (CON-301) ──
await openWall("r=living&s=round&w=50&h=50&f=brass&x=0&y=130&q=4&gap=20&fresh=1");
const setPrice = (await prices()).all;
check(await clickEl(`document.querySelector('[data-split]')`), "'Set each mirror on its own' with the mouse");
await settle();
check(await holds(4), `the set of four is four mirrors in the list (${await count()}, ${await b.ev(`JSON.stringify({button:document.querySelector('[data-split]')?.disabled??'gone',open:document.querySelector('[data-fold=qty]')?.open,q:location.search})`)})`);
const xs = async () => { const s = await query(); return [s, ...s.getAll("more").map((m) => new URLSearchParams(m))].map((m) => [+m.get("x"), +m.get("q")]); };
check(JSON.stringify(await xs()) === JSON.stringify([[-105, 1], [-35, 1], [35, 1], [105, 1]]), `each hangs where it was (${JSON.stringify(await xs())})`);
p = await prices();
check(p.all === setPrice && p.lines.length === 4, `the price has not changed (${setPrice}, then ${p.all})`);
check(await b.wait(`document.activeElement?.matches('.onwall-piece[aria-pressed="true"]')`), "the focus is on the mirror in hand, in the list");
check(!(await b.ev(`!!document.querySelector('[data-add="mirror"]')`)), "no fifth mirror");
check(await clickEl(`document.querySelectorAll('.onwall-piece')[2]`), "the third mirror picked");
await b.ev(`document.querySelector('.studio-view').focus()`);
// one press: two, on a slow machine, may settle as two steps to undo
await key("ArrowUp", 8);
await says("&y=140&");
await settle();
q = await query();
check(q.get("x") === "35" && q.get("y") === "140" && q.getAll("more").every((m) => new URLSearchParams(m).get("y") === "130"), `it moves alone (${q.get("x")}, ${q.get("y")})`);
await shot("split");
await key("z", process.platform === "darwin" ? 4 : 2);
check(await b.wait(`new URLSearchParams(location.search).get("y") === "130"`, 5000), "undo puts it back");
check(await clickEl(`document.querySelector('[data-remove="3"]')`), "one mirror taken off");
check(await holds(3), `three mirrors left (${await count()})`);

// ── the far end of the zoom (CON-302) ──
// on the canvas itself: on the phone layout the page may have scrolled the view away from the pointer
const zoom = async (by) => {
  for (let i = 0; i < 25; i++) { await b.ev(`${canvas}.dispatchEvent(new WheelEvent('wheel',{deltaY:${by},bubbles:true,cancelable:true}))`); await sleep(40); }
  await sleep(1200);
  return b.ev(`window.__studioCost().fov`);
};
const usual = await b.ev(`window.__studioCost().fov`);
const wide = await zoom(120);
await b.ev(`document.querySelector('.studio-view').scrollIntoView({block:'center',behavior:'instant'})`);
await shot("far");
check(wide > usual * 1.3, `zoomed right out, the lens opens on the whole room (${usual.toFixed(1)}° to ${wide.toFixed(1)}°)`);
check(Math.abs((await zoom(-120)) - usual) < 0.1, "zoomed back in, the lens is the usual one");

await readPageVT();
check(pageVT === 0, `no change in the studio replays the page transition (${pageVT} animations)`);
check(b.errors.length === 0, `no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

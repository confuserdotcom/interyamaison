// The wall composer's own list (CON-167): the panel follows the television, niches and drawers are dragged, resized,
// typed and moved by keyboard, the lights have their places, and the price follows:
//   node scripts/e2e/wall-pieces.mjs http://localhost:3112 1440 900 fr
// Dragged with a real mouse on a computer and a real finger on a phone. SHOTS_DIR=<folder> keeps pictures.
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const { check, done } = checker();
const tag = `${W}px ${lang}`, phone = +W < 700;
const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
const b = await open(+W, +H);
const shot = async (n) => process.env.SHOTS_DIR && b.shot(join(process.env.SHOTS_DIR, `${W}-${n}.png`));
const tab = async (t) => { await b.click(`#cp-tab-${t}`); await b.wait(`${q(`#cp-tab-${t}`)}.getAttribute("aria-selected") === "true"`); await sleep(400); };
const total = () => b.ev(`Number(${q(".cp-price")}.dataset.total)`);
const width = () => b.ev(`${q(".cp-width input")}.value`);
/** the picked piece's four numbers, as its boxes show them */
const box = () => b.ev(`[...document.querySelectorAll(".cp-piece-set .cp-cm input")].map((i) => +i.value)`);
const type = async (n, value) => { await b.fill(`.cp-piece-set .cp-cm:nth-of-type(${n}) input`, String(value)); await b.key("Enter"); await sleep(250); };
/** pulls what is at the middle of `selector` by so many cm to the right and up, and lets go */
const drag = async (selector, cmX, cmY) => {
  const s = await b.ev(`(() => { ${q(".ws-grid")}.scrollIntoView({ block: "center", behavior: "instant" }); const g = ${q(".ws-grid")}.getBoundingClientRect(), r = ${q(selector)}.getBoundingClientRect(), cm = ${q(".ws-grid")}.style.getPropertyValue("--rw"); return { x: r.x + r.width / 2, y: r.y + r.height / 2, px: g.width / cm, hit: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.className }; })()`);
  const at = (k) => ({ x: s.x + cmX * s.px * k, y: s.y - cmY * s.px * k });
  if (phone) {
    await b.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
    for (let i = 1; i <= 8; i++) { await b.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(i / 8)] }); await sleep(20); }
    await b.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await b.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at(0), button: "left", clickCount: 1 });
    for (let i = 1; i <= 8; i++) { await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at(i / 8), button: "left", buttons: 1 }); await sleep(20); }
    await b.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at(1), button: "left", clickCount: 1 });
  }
  await sleep(300);
};
const near = (a, c, by = 5) => a.length === c.length && a.every((n, i) => Math.abs(n - c[i]) <= by);

await b.go(`${base}/${lang}`, { wait: 2500 });
await b.ready("#cp-tab-work");
await b.click('input[name="cp-work"][value="tv"]');
await b.wait(`${q(".ws")}.dataset.work === "tv"`);

// the television sets the width of the wood: 15 to 20 cm on each side
await tab("size");
check((await width()) === "160", `${tag}: a 55 inch television gives a 160 cm wall (${await width()})`);
for (const [inches, cm] of [["65", "180"], ["75", "205"]]) { await b.click(`input[name="cp-tv"][value="${inches}"]`); await sleep(300); check((await width()) === cm, `${tag}: ${inches} inches gives ${cm} cm (${await width()})`); }
await b.fill(".cp-tv-other input", "35"); await b.key("Enter"); await sleep(300);
check((await width()) === "115", `${tag}: a size typed by hand works, 35 inches gives 115 cm (${await width()})`);
await b.click('input[name="cp-tv"][value="75"]'); await sleep(300);

// niches and drawers on the grid
await tab("storage");
check(await b.ev(`!/porte|door|coulis|slid|amorti|soft|push/i.test(${q(".cp-picks")}.textContent)`), `${tag}: no door, runner or push opening is offered`);
const pieces = `document.querySelectorAll(".ws-item").length`;
for (let n = await b.ev(pieces); n > 0; n--) { await b.click(".cp-piece"); await b.click(".cp-remove"); await sleep(200); }
const bare = await total();
await b.click('[data-add="niche"]'); await sleep(300);
const made = await box();
check((await b.ev(pieces)) === 1 && made[0] === 165 && made[1] === 30, `${tag}: a niche is added as wide as the 75 inch screen (${made})`);
await type(1, 100);
const born = await box();
check((await total()) === bare + 400, `${tag}: it adds 400 DH (${bare} to ${await total()})`);
await drag(".ws-item-move", 30, 20);
check(near(await box(), [100, 30, born[2] + 30, born[3] + 20]), `${tag}: dragging moves it (${born} to ${await box()})`);
const moved = await box();
await drag('.ws-corner[data-corner="ne"]', 20, 10);
check(near(await box(), [120, 40, moved[2], moved[3]]), `${tag}: a corner resizes it, the far corner stays (${moved} to ${await box()})`);
await shot("grid");
await type(1, 100); await type(2, 30);
check(near(await box(), [100, 30, moved[2], moved[3]], 0), `${tag}: exact sizes can be typed (${await box()})`);
await b.ev(`${q(".ws-item-move")}.focus({ preventScroll: true }); true`);
await b.key("ArrowLeft");
check((await box())[2] === moved[2] - 5, `${tag}: an arrow key moves it by 5 cm (${await box()})`);
await b.key("ArrowRight", { shift: true }); 
check((await box())[0] === 105, `${tag}: shift and an arrow resize it (${await box()})`);
await b.key("ArrowLeft", { shift: true });
// the buttons beside a number do the same, and the size is found from any step: a tap on the niche opens it
await b.click('.cp-piece-set .cp-cm:nth-of-type(2) .cp-step:last-of-type'); await sleep(250);
check((await box())[1] === 35, `${tag}: + makes the niche 5 cm higher (${await box()})`);
await b.click('.cp-piece-set .cp-cm:nth-of-type(2) .cp-step'); await sleep(250);
await tab("style");
await b.click(".ws-niche-tap");
check(await b.wait(`${q("#cp-tab-storage")}.getAttribute("aria-selected") === "true" && !!${q(".cp-piece-set")}`), `${tag}: a tap on the niche, on another step, opens its size`);
await tab("size");
check((await box()).length === 4, `${tag}: the size step has the niche's size too`);
await tab("storage");
// never over the screen
const free = await box();
await drag(".ws-item-move", 0, -70);
const over = await b.ev(`(() => { const a = ${q(".ws-item")}.getBoundingClientRect(), t = ${q(".ws-tv")}.getBoundingClientRect(); return a.left < t.right - 1 && a.right > t.left + 1 && a.top < t.bottom - 1 && a.bottom > t.top + 1; })()`);
check(!over, `${tag}: it never covers the television (${free} to ${await box()})`);
const plain = await total();
await b.click('input[name="piece-led"]'); await sleep(200);
check((await total()) === plain + 200, `${tag}: its LED adds 200 DH`);
await b.click('input[name="piece-glass"]'); await sleep(200);
check((await total()) === plain + 200 + 500, `${tag}: a glass of 1 m adds 500 DH (${await total()})`);
await type(1, 105);
check((await total()) >= plain + 200 + 700, `${tag}: over 1 m the glass is 700 DH (${await total()})`);
await b.click('[data-add="drawer"]'); await sleep(300);
check((await b.ev(pieces)) === 2, `${tag}: a drawer is added`);
await shot("pieces");

// the television changes size: the pieces follow it, nothing lands on anything, and going back brings everything back
const spots = () => b.ev(`JSON.stringify([...document.querySelectorAll(".ws-item")].map((e) => ["--x", "--y", "--rw", "--rh"].map((k) => +e.style.getPropertyValue(k))))`);
if (await b.ev(`!${q('input[name="cp-storage"][value="shelves"]')}.checked`)) { await b.click('[data-fold="storage"] summary'); await sleep(300); await b.click('input[name="cp-storage"][value="shelves"]'); await sleep(300); }
check((await b.ev(`document.querySelectorAll(".ws-board").length`)) > 0, `${tag}: the shelves show on the wall`);
await b.click('[data-add="drawer"]'); await sleep(300);
const arranged = await spots();
for (const inches of ["85", "43", "32", "75"]) {
  await tab("size"); await b.click(`input[name="cp-tv"][value="${inches}"]`); await sleep(350); await tab("storage");
  const touching = await b.ev(`(() => { const r = [...document.querySelectorAll(".ws-item, .ws-tv, .ws-board")].map((e) => [e.className, e.getBoundingClientRect()]); return r.flatMap(([a, x], i) => r.slice(i + 1).filter(([, y]) => x.left < y.right - 2 && y.left < x.right - 2 && x.top < y.bottom - 2 && y.top < x.bottom - 2).map(([c]) => a + " / " + c)); })()`);
  check(!touching.length, `${tag}: at ${inches} inches nothing covers anything (${touching})`);
  await shot(`tv-${inches}`);
}
check((await spots()) === arranged, `${tag}: back at 75 inches every piece is where it was`);

// every place a strip can go shows on the wall
await tab("light");
const places = await b.ev(`[...document.querySelectorAll('.cp-picks input[name="cp-light"]')].filter((i) => !i.disabled).length`);
check(places >= 7, `${tag}: ${places} places for a light`);
for (const box of await b.ev(`[...document.querySelectorAll('.cp-picks input[name="cp-light"]')].filter((i) => !i.disabled && !i.checked).map((i) => i.value)`)) await b.click(`input[name="cp-light"][value="${box}"]`);
if (await b.ev(`${q(".wall-switch")}.getAttribute("aria-checked") !== "true"`)) await b.click(".wall-switch");
await sleep(1200); await shot("lights");

// the bill
await tab("price");
const bill = await b.ev(`[...document.querySelectorAll(".cp-bill dd")].map((e) => Number(e.textContent.replace(/[^0-9]/g, "")) * (/^\\s*[−-]/.test(e.textContent) ? -1 : 1))`);
check(bill.length >= 4 && bill.at(-1) === (await total()) && bill.slice(0, -1).reduce((n, x) => n + x, 0) === bill.at(-1), `${tag}: the bill ends on the price shown (${bill})`);
check((await b.ev("Math.max(innerWidth, document.documentElement.scrollWidth)")) <= +W, `${tag}: nothing widens the page`);
await shot("bill");
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
b.close();
process.exit(done() ? 1 : 0);

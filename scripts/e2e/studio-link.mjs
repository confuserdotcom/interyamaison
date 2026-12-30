// The configurator's panel: built ahead of time, filled from a shared link, used by keyboard.
// usage: node scripts/e2e/studio-link.mjs http://localhost:3112 [width] [height]
// Needs a running build; does not need WebGL, so it runs in CI.
//
// - the page's HTML already holds the heading and every control (nothing waits for three.js)
// - a shared link fills the panel, and the address keeps that mirror (not the default one)
// - keyboard only: arrow keys change the shape, Space flips a toggle, an arrow moves a slider,
//   Enter opens a closed drop-down; each change shows in the summary and in the address
// - reloading the address brings back the same mirror
// - switching language keeps the design: the query rides along to the other language (CON-125)
// - no console errors (a mismatch between the built page and the browser would show here)
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();

// 1. the built HTML, before any script runs
const html = await (await fetch(`${root}/en/configurateur`)).text();
const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
check(/<h1>[^<]+<\/h1>/.test(main), "the heading is in the page's HTML");
check(/class="studio-panel"/.test(main) && (main.match(/type="radio"/g) ?? []).length > 10, "the panel and its choices are in the page's HTML");
check(!main.includes("<!--$!-->"), "no part of the page is left for the browser to build");

const b = await open(+W, +H);
const q = (s) => b.ev(s);
const param = (k) => q(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
const checked = (name) => q(`document.querySelector('input[name=${name}]:checked')?.parentElement.textContent.trim()`);
const rows = () => q(`[...document.querySelectorAll('.sheet-rows dd')].map((d) => d.textContent)`);

// 2. a shared link
await b.go(`${root}/en/configurateur?r=salon&s=round&w=80&f=silver&g=bronze&q=2&b=1`);
await sleep(500);
check((await checked("room")) === "Hair salon", `the link's room is picked (${await checked("room")})`);
check((await checked("shape")) === "Round", `the link's shape is picked (${await checked("shape")})`);
check((await param("s")) === "round" && (await param("f")) === "silver" && (await param("g")) === "bronze" && (await param("b")) === "1" && (await param("q")) === "2",
  `the address keeps the shared mirror (${await q("location.search")})`);
check(await q(`document.querySelector('[data-fold=glass] input[type=checkbox]:checked') !== null`), "the bevel from the link is ticked");

// 3. keyboard only
async function tabTo(selector, max = 80) {
  for (let i = 0; i < max; i++) {
    await b.key("Tab");
    if (await q(`!!document.activeElement?.matches(${JSON.stringify(selector)})`)) return true;
  }
  return false;
}
/**
 * waits until an opened drop-down can be tabbed into: its field is drawn and has stopped moving. Half a second was
 * not always enough on a slow runner: Tab then went past the closed content, on main too (25 December 2026)
 */
const unfolded = async (id, field) => {
  const it = `document.querySelector('[data-fold=${id}][open] ${field}')`;
  await b.wait(`(${it}?.getBoundingClientRect().height ?? 0) > 0`, 10000);
  await b.rest(it);
};
check(await tabTo("input[name=shape]:checked"), "Tab reaches the picked shape");
const before = await param("s");
await b.key("ArrowDown");
// the link is written a moment after the choice (it trails by 120 ms); give a slow runner time
for (let i = 0; i < 20 && (await param("s")) === before; i++) await sleep(200);
const after = await param("s");
check(after && after !== before, `an arrow key picks the next shape (${before} → ${after})`);
const shapeLabel = await checked("shape");
const summary = await rows();
check(summary?.includes(shapeLabel), `the summary says so (${shapeLabel} in ${JSON.stringify(summary)})`);

check(await tabTo("[data-fold=size] > summary"), "Tab reaches the closed sizes");
await b.key("Enter");
await unfolded("size", "input[type=range]");
check(await q(`document.querySelector('[data-fold=size]').open && !document.querySelector('[data-fold=shape]').open`), "Enter opens them, and closes the shapes");
check(await tabTo(".slider input[type=range]"), "Tab reaches the first slider");
const w0 = +(await q("document.activeElement.value"));
await b.key("ArrowUp");
await sleep(200);
const w1 = +(await q("document.activeElement.value"));
for (let i = 0; i < 20 && +(await param("w")) !== w1; i++) await sleep(200);
check(w1 > w0 && +(await param("w")) === w1, `an arrow key moves the slider and the address follows (${w0} → ${w1})`);

// the glass starts closed: Enter on its title opens it
check(await q(`!document.querySelector('[data-fold=glass]').open`), "the glass starts closed");
check(await tabTo("[data-fold=glass] > summary"), "Tab reaches its title");
await b.key("Enter");
await unfolded("glass", "input");
check(await q(`document.querySelector('[data-fold=glass]').open`), "Enter opens it");

check(await tabTo("[data-fold=glass][open] input[type=checkbox]:checked"), "Tab reaches the ticked bevel");
await b.key(" ");
// the address is written a moment after the change; on a slow runner (CI, 3D view starting) that moment is longer
for (let i = 0; i < 20 && (await param("b")) !== null; i++) await sleep(200);
check((await param("b")) === null,
  `Space unticks it and the address drops it (ticked: ${await q("document.activeElement.checked")}, focus: ${await q("document.activeElement.closest('label')?.textContent.trim()")}, ${await q("location.search")})`);

// 4. the address brings the same mirror back
const saved = await q("location.search");
await b.go(`${root}/en/configurateur${saved}`);
// the built page shows the usual mirror until the browser has read the address: on a slow runner that took
// more than half a second, and the language switch was then pressed before the page could answer
await b.wait(`document.querySelector('input[name=shape]:checked')?.parentElement.textContent.trim() === ${JSON.stringify(shapeLabel)}`, 15000);
await sleep(300);
check((await q("location.search")) === saved, "reloading keeps the address as it was");
check((await checked("shape")) === shapeLabel, `reloading brings back the shape (${await checked("shape")})`);
check(+(await q(`document.querySelector('.slider input[type=range]').value`)) === w1, "and the size");

// 5. switching language keeps the design (CON-125): the query rides along to the other language
const savedSearch = await q("location.search");
const h1 = () => q(`document.querySelector('main h1')?.textContent?.trim()`);
check(await h1() === "Your mirror, to your measurements", `the page is in English (${await h1()})`);

async function switchLang(to) {
  // in the header at every size, one tap (CON-454)
  await b.click(`.site-header-end > .lang a[href^="/${to}/configurateur"]`);
  check(await b.wait(`location.pathname === "/${to}/configurateur"`, 10000), `the address is /${to}/configurateur (${await q("location.pathname")})`);
  await sleep(600);
}

await switchLang("fr");
if (+W < 900) check(await q(`!document.querySelector('.site-menu[data-open]')`), "switching language closes the phone menu");
check((await q("location.search")) === savedSearch, `the design rides along (${await q("location.search")})`);
check(await h1() === "Votre miroir, à vos mesures", `and the page is in French (${await h1()})`);
check((await param("s")) === after, `the picked shape survived (${await param("s")})`);
check(+(await q(`document.querySelector('.slider input[type=range]').value`)) === w1, "and the size");
check((await param("f")) === "silver" && (await param("g")) === "bronze" && (await param("q")) === "2", "and the frame, glass and LED choices");

await switchLang("en");
check((await q("location.search")) === savedSearch, `and back to English with the same design (${await q("location.search")})`);
check((await param("s")) === after, "the shape is still the picked one");

const errs = b.errors.filter((e) => !/DevTools|_vercel|WebGL|THREE/.test(e));
check(errs.length === 0, `no script errors${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
b.close();
process.exit(done() ? 1 : 0);

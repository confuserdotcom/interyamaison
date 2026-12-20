// The catalogue is built once and cached; its filters work in the browser, from the address (CON-356).
// A filter changes the list and the address in place (no page change, no fade, no jump to the
// top); back undoes it; a filtered address opened directly shows the same list; the category
// tabs keep the filters; and a click on "Catalogue" from another page lands on the finished page.
// Needs Google Chrome and a running build: npx next build && npx next start -p 3112, then
//   node scripts/e2e/catalogue-filters.mjs http://localhost:3112 1440 900
//   node scripts/e2e/catalogue-filters.mjs http://localhost:3112 390 844
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
const tag = `${w}px`;
const phone = +w <= 600;
const { check, done } = checker();
const b = await open(+w, +h);

const cards = () => b.ev(`document.querySelectorAll(".cgrid > *").length`);
const count = () => b.ev(`document.querySelector(".cat-count p").textContent.trim()`);
const path = () => b.ev(`location.pathname + location.search`);
/** clicks the filter chip with this text; on a phone the sheet is opened first */
async function pick(text) {
  if (phone && !(await b.ev(`document.querySelector(".fsheet").open`))) { await b.click(".fsheet-open"); await sleep(400); }
  const ok = await b.ev(`(() => { const a = [...document.querySelectorAll(".cat-filters .chip")].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (!a) return false; a.click(); return true; })()`);
  await sleep(500);
  return ok;
}

// from another page, a click on Catalogue: the list is there from the first moment of the fade
await b.go(`${base}/fr/atelier`, { wait: 3000 });
await b.ev(`(() => { const a = [...document.querySelectorAll("a")].find((x) => x.getAttribute("href") === "/fr/catalogue"); a.click(); })()`);
let early = 0;
for (let i = 0; i < 30 && !early; i++) { early = await cards(); if (!early) await sleep(50); }
check(early === 15 || early > 0, `${tag}: after a click on Catalogue the pieces are on screen while it fades in (${early})`);
check(!(await b.ev(`!!document.querySelector("[data-loading]")`)), `${tag}: no loading skeleton on the way`);
await sleep(800);

const all = await cards();
check(all > 0 && (await count()).startsWith(String(all)), `${tag}: all pieces listed, and counted (${all}, "${await count()}")`);

// a room filter: fewer pieces, the address says so, the page did not change or scroll
await b.ev(`window.scrollTo(0, 300)`);
const y0 = await b.ev(`scrollY`);
await b.ev(`window.__samePage = 1`);
check(await pick("Salon"), `${tag}: the Salon chip is there`);
const fadedOnPick = await b.ev(`!!document.activeViewTransition`);
const salon = await cards();
check(/room=salon/.test(await path()), `${tag}: the address carries the room (${await path()})`);
check(salon > 0 && salon < all, `${tag}: the room keeps some pieces (${salon} of ${all})`);
check((await count()).startsWith(String(salon)), `${tag}: the count follows (${await count()})`);
check(await b.ev(`window.__samePage === 1`), `${tag}: no page load`);
check(!fadedOnPick, `${tag}: no page fade for a filter`);
if (!phone) check(Math.abs((await b.ev(`scrollY`)) - y0) < 4, `${tag}: the page stays where it was`);
check(await b.ev(`[...document.querySelectorAll(".cat-filters .chip")].find((x) => x.textContent.trim() === "Salon").getAttribute("aria-current") === "true"`), `${tag}: the chip shows it is on`);

// a budget on top
check(await pick("1 000 – 2 000 DH"), `${tag}: the budget chip is there`);
const both = await cards();
check(/room=salon/.test(await path()) && /budget=1000-2000/.test(await path()), `${tag}: both filters in the address (${await path()})`);
check(both <= salon, `${tag}: the budget narrows the list (${both} of ${salon})`);
if (phone) check(await b.ev(`document.querySelector(".fsheet").open`), `${tag}: the sheet stays open while picking`);

// back undoes the last filter
if (phone) { await b.click(".fsheet-foot .btn"); await sleep(400); }
await b.ev(`history.back()`);
await sleep(600);
check(!/budget=/.test(await path()) && /room=salon/.test(await path()), `${tag}: back undoes the budget (${await path()})`);
check((await cards()) === salon, `${tag}: and the list follows (${await cards()})`);

// the same filters opened directly: the same list
await b.go(`${base}/fr/catalogue?room=salon&budget=1000-2000`, { wait: 3000 });
check((await cards()) === both, `${tag}: a filtered address opened directly shows the same list (${await cards()} = ${both})`);

// a category tab keeps the filters
await b.go(`${base}/fr/catalogue?room=salon`, { wait: 3000 });
const tab = await b.ev(`document.querySelector('.cat-tabs a[href^="/fr/catalogue/miroirs"]')?.getAttribute("href")`);
check(tab === "/fr/catalogue/miroirs?room=salon", `${tag}: the tabs keep the filters (${tab})`);

// clearing comes back to everything
await b.go(`${base}/fr/catalogue?budget=2000-`, { wait: 3000 });
await b.ev(`document.querySelector(".cat-count .link")?.click()`);
await sleep(500);
check((await path()) === "/fr/catalogue" && (await cards()) === all, `${tag}: clearing shows every piece again (${await path()}, ${await cards()})`);

check(b.errors.length === 0, `${tag}: no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

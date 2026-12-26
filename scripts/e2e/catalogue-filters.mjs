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
/**
 * waits until React has taken over the filters: before that a chip is a plain link (it still works,
 * as a page load), and a slow runner can be a few seconds behind the page drawing
 */
async function interactive() {
  for (let i = 0; i < 120; i++) {
    if (await b.ev(`(() => { const a = document.querySelector(".cat-filters .chip"); return !!a && Object.keys(a).some((k) => k.startsWith("__reactProps")); })()`)) return true;
    await sleep(250);
  }
  return false;
}
/** clicks the filter chip with this text; on a phone the sheet is opened first */
async function pick(text) {
  await interactive();
  if (phone && !(await b.ev(`document.querySelector(".fsheet").open`))) { await b.click(".fsheet-open"); await sleep(400); }
  const ok = await b.ev(`(() => { const a = [...document.querySelectorAll(".cat-filters .chip")].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (!a) return false; a.click(); return true; })()`);
  await sleep(500);
  return ok;
}

// from another page, a click on Catalogue: the list is there from the first moment of the fade
await b.go(`${base}/fr/atelier`, { wait: 1000 });
// click only once the link is live (a click before hydration reloads the whole page) and Next has
// prefetched the catalogue (a click before that waits on the server, CON-398). A busy CI runner
// clicked too early now and then, and the old 1.5 s window was too short for it (CON-397).
const catalogueLink = `[...document.querySelectorAll('a[href="/fr/catalogue"]')].find((a) => a.offsetWidth > 0)`;
const live = `(() => { const a = ${catalogueLink}; return !!a && Object.keys(a).some((k) => k.startsWith("__reactProps")); })()`;
// Mobile waits for intent. Exercise the same link as the click below, keeping the
// prefetched navigation case separate from the cold navigation in slow-arrival.mjs.
if (phone) {
  check(await b.wait(live, 15000), `${tag}: the Catalogue link is ready for touch`);
  await b.ev(`${catalogueLink}.dispatchEvent(new Event("touchstart", { bubbles: true }))`);
}
// Next prefetches a page in two requests (its route tree, then its data): wait for both
const fetched = `performance.getEntriesByType("resource").filter((e) => /\\/fr\\/catalogue\\?_rsc=/.test(e.name) && e.responseEnd > 0).length >= 2`;
check(await b.wait(`${live} && ${fetched}`, 15000), `${tag}: the Catalogue link is live and prefetched before the click`);
await sleep(200);
// watch the whole way, not one moment: a moment with no page heading, and the pieces when the page changes
await b.ev(`(() => {
  window.__skel = false; window.__early = -1;
  new MutationObserver(() => {
    if (!document.querySelector("main h1")) window.__skel = true;
    if (window.__early < 0 && location.pathname === "/fr/catalogue" && document.querySelector(".cat-hero, .cgrid")) window.__early = document.querySelectorAll(".cgrid > *").length;
  }).observe(document.body, { childList: true, subtree: true });
  ${catalogueLink}.click();
  return true;
})()`);
check(await b.wait("window.__early >= 0", 10000), `${tag}: the catalogue arrives after the click`);
const early = await b.ev("window.__early");
check(early > 0, `${tag}: after a click on Catalogue the pieces are on screen while it fades in (${early})`);
check(!(await b.ev("window.__skel")), `${tag}: never a blank page on the way, one page or the other`);
await sleep(800);

check(await interactive(), `${tag}: the filters become interactive`);
// React holds new commits while a page fade runs, so a chip pressed inside it applies when the fade
// ends. The fade is 300 ms; on a busy CI runner it ran for seconds and the test read the list early.
const t0 = Date.now();
check(await b.wait("!document.activeViewTransition", 15000), `${tag}: the page fade ends (${Date.now() - t0} ms after the filters were live)`);
// the list follows the address only once React has drawn it from there: #cat-grid marks the
// fallback the built page carries (CatalogueBody's \`pre\`), and must be gone by now
const drawn = await b.wait(`!document.getElementById("cat-grid")`, 10000);
const state = await b.ev(`JSON.stringify({ grid: !!document.getElementById("cat-grid"), y: scrollY, nav: document.documentElement.hasAttribute("data-nav"), vt: !!document.activeViewTransition })`);
check(drawn, `${tag}: React draws the list from the address (${state})`);
const all = await cards();
check(all > 0 && (await count()).startsWith(String(all)), `${tag}: all pieces listed, and counted (${all}, "${await count()}")`);

// a room filter: fewer pieces, the address says so, the page did not change or scroll
await b.ev(`window.scrollTo(0, 300)`);
const y0 = await b.ev(`scrollY`);
await b.ev(`window.__samePage = 1`);
// counts every page cross-fade from here on: one sampled moment can miss a short one
await b.ev(`(() => { window.__fades = 0; const o = document.startViewTransition.bind(document); document.startViewTransition = (...a) => { const t = o(...a); t.ready.then(() => { if (document.documentElement.getAnimations({ subtree: true }).some((x) => /^page-/.test(x.animationName))) window.__fades++; }, () => {}); return t; }; })()`);
check(await pick("Salon"), `${tag}: the Salon chip is there`);
const fadedOnPick = await b.ev(`window.__fades`);
const salon = await cards();
check(/room=salon/.test(await path()), `${tag}: the address carries the room (${await path()})`);
check(salon > 0 && salon < all, `${tag}: the room keeps some pieces (${salon} of ${all})`);
check((await count()).startsWith(String(salon)), `${tag}: the count follows (${await count()})`);
check(await b.ev(`window.__samePage === 1`), `${tag}: no page load`);
check(!fadedOnPick, `${tag}: no page fade for a filter (${fadedOnPick})`);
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
check((await b.ev(`window.__fades`)) === 0, `${tag}: no fade for the budget or for back (${await b.ev(`window.__fades`)})`);

// the same filters opened directly: the same list
await b.go(`${base}/fr/catalogue?room=salon&budget=1000-2000`, { wait: 3000 });
await interactive();
check((await cards()) === both, `${tag}: a filtered address opened directly shows the same list (${await cards()} = ${both})`);

// a category tab keeps the filters
await b.go(`${base}/fr/catalogue?room=salon`, { wait: 3000 });
await interactive();
const tab = await b.ev(`document.querySelector('.cat-tabs a[href^="/fr/catalogue/miroirs"]')?.getAttribute("href")`);
check(tab === "/fr/catalogue/miroirs?room=salon", `${tag}: the tabs keep the filters (${tab})`);

// clearing comes back to everything
await b.go(`${base}/fr/catalogue?budget=2000-`, { wait: 3000 });
await interactive();
await b.ev(`document.querySelector(".cat-count .link")?.click()`);
await sleep(500);
check((await path()) === "/fr/catalogue" && (await cards()) === all, `${tag}: clearing shows every piece again (${await path()}, ${await cards()})`);

// A direct visit should hydrate the original grid, even on a slow phone.
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `
  const watch = new MutationObserver(() => {
    const card = document.querySelector("#cat-grid > *");
    if (card) { window.firstChip = document.querySelector(".cat-filters .chip"); window.firstCard = card; watch.disconnect(); }
  });
  watch.observe(document, { childList: true, subtree: true });
` });
await b.go(`${base}/fr/catalogue`, { wait: 1000 });
check(await interactive() && await b.wait('!document.getElementById("cat-grid")', 10000)
  && await b.ev('window.firstCard === document.querySelector(".cgrid > *")'),
  `${tag}: the catalogue keeps its server-rendered cards when filters become interactive`);

check(await b.ev('!!window.firstChip && window.firstChip === document.querySelector(".cat-filters .chip")'),
  `${tag}: the catalogue also keeps the original filter controls`);

// a filtered link opened from outside is right from its first frame: with the page's own scripts
// held back (React never starts), only the inline script runs, and it has already filtered the list
{
  const raw = await open(+w, +h);
  await raw.send("Network.enable");
  await raw.send("Network.setBlockedURLs", { urls: ["*/_next/static/*chunks/*.js"] });
  await raw.go(`${base}/fr/catalogue?room=salon&budget=1000-2000`, { wait: 2500 });
  const seen = await raw.ev(`[...document.querySelectorAll("#cat-grid > *")].filter((e) => e.offsetParent !== null).length`);
  check(seen === both, `${tag}: before any page script, a filtered link already shows its ${both} pieces (${seen})`);
  check((await raw.ev(`document.getElementById("cat-count").textContent`)).startsWith(String(both)), `${tag}: and its count`);
  check(await raw.ev(`[...document.querySelectorAll(".cat-filters .chip[aria-current=true]")].length === 2`), `${tag}: and its two chips on`);
  check(await raw.ev(`document.querySelector('.cat-tabs a[href^="/fr/catalogue/miroirs"]').getAttribute("href") === "/fr/catalogue/miroirs?room=salon&budget=1000-2000"`), `${tag}: and tabs that keep the filters`);
  await raw.go(`${base}/fr/catalogue?room=salon&budget=2000-`, { wait: 2500 });
  const none = await raw.ev(`(() => { const g = document.getElementById("cat-grid"); const e = document.getElementById("cat-empty"); return { grid: g.offsetParent !== null, empty: !e.hidden } })()`);
  const want = await (async () => { await b.go(`${base}/fr/catalogue?room=salon&budget=2000-`, { wait: 3000 }); await interactive(); return cards(); })();
  if (want === 0) check(!none.grid && none.empty, `${tag}: a link that keeps nothing says so before any page script (${JSON.stringify(none)})`);
  raw.close();
}

// the page as React draws it agrees with what the inline script drew: no error, no mismatch
await b.go(`${base}/fr/catalogue?room=salon&budget=1000-2000`, { wait: 3000 });
await interactive();
check((await cards()) === both, `${tag}: once the page's script runs, the same ${both} pieces`);

check(b.errors.length === 0, `${tag}: no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 3).join(" | ")}` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

// A quick tap on a slow line (CON-398): the visitor taps a link before Next has prefetched its
// page. The page they are on stays, a hairline at the top says the tap was heard, and then the
// next page fades in once, whole: never a blank page or loading shapes in between.
// usage: node scripts/e2e/slow-arrival.mjs http://localhost:3112 390 844
import { checker, open } from "./browser.mjs";

const [base = "http://localhost:3112", w = "390", h = "844"] = process.argv.slice(2);
const tag = `${w}`;
const b = await open(+w, +h);
const { check, done } = checker();

// Next prefetches a page once its link is on screen: keep the catalogue's from landing, as when
// the visitor taps before it could
await b.send("Network.enable");
await b.send("Network.setBlockedURLs", { urls: ["*/fr/catalogue?_rsc=*"] });
// The hairline's own click listener (components/motion/NavPending.tsx) lands a moment after the link
// is live. On a loaded runner the test clicked in between: the page opened, no hairline. Note when it
// is there; "_blank" is in no other click listener on the document, and survives minifying.
await b.init(`(() => { const add = document.addEventListener; document.addEventListener = function (type, fn, ...rest) { if (type === "click" && String(fn).includes("_blank")) window.__hairline = true; return add.call(this, type, fn, ...rest); }; })()`);
await b.go(`${base}/fr/atelier`, { wait: 1500 });
check(await b.wait(`(() => { const a = [...document.querySelectorAll("a")].find((x) => x.getAttribute("href") === "/fr/catalogue"); return !!a && Object.keys(a).some((k) => k.startsWith("__reactProps")); })()`, 15000), `${tag}: the Catalogue link is live`);
check(await b.wait(`window.__hairline === true`, 15000), `${tag}: and the hairline is listening`);
// from here every request takes 1.2 s
await b.send("Network.setBlockedURLs", { urls: [] });
await b.send("Network.emulateNetworkConditions", { offline: false, latency: 1200, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (1024 * 1024) / 8 });
await b.send("Network.setCacheDisabled", { cacheDisabled: true });
await b.ev(`(() => {
  window.__w = { blank: false, going: false, shapes: false, oldGone: -1 };
  new MutationObserver(() => {
    if (!document.querySelector("main h1")) window.__w.blank = true;
    if (document.querySelector("[data-loading]")) window.__w.shapes = true;
    if (document.documentElement.hasAttribute("data-going")) window.__w.going = true;
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-going"] });
  [...document.querySelectorAll("a")].find((x) => x.getAttribute("href") === "/fr/catalogue").click();
  return true;
})()`);
check(await b.wait(`document.documentElement.hasAttribute("data-going") && location.pathname === "/fr/atelier"`, 3000), `${tag}: while the catalogue is on its way, the atelier stays and the hairline shows`);
check(await b.wait(`location.pathname === "/fr/catalogue" && !!document.querySelector(".cgrid .pcard")`, 20000), `${tag}: the catalogue arrives`);
check(await b.wait(`!document.documentElement.hasAttribute("data-going")`, 2000), `${tag}: the hairline goes once it is there`);
const seen = await b.ev("window.__w");
check(seen.going, `${tag}: the hairline showed on the way`);
check(!seen.blank, `${tag}: never a blank page on the way`);
check(!seen.shapes, `${tag}: no loading shapes on the way`);
process.exit(done() ? 1 : 0);

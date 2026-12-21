// One page transition per navigation, and a press right after the new page shows is not lost
// (CON-274). "Buy now" goes from a product to the checkout: the page cross-fades once, and a real
// press on the checkout's first field while the fade still runs focuses that field.
// usage: node scripts/e2e/page-transition.mjs http://localhost:3112 1440 900
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
const tag = `${w}`;
const b = await open(+w, +h);
const { check, done } = checker();

await b.go(`${base}/fr`);
await b.ev("localStorage.clear(); sessionStorage.clear(); true");
await b.go(`${base}/fr/produit/miroir-organique-laiton`);
await b.ev("document.documentElement.style.scrollBehavior='auto'; true");
await sleep(500);

// count the view transitions the page starts
await b.ev(`(() => {
  window.__vt = 0;
  const start = document.startViewTransition.bind(document);
  document.startViewTransition = (arg) => { window.__vt++; return start(arg); };
  return true;
})()`);

// the fade lasts about 9 frames: played 10 times slower, a press from here reliably lands inside it
await b.send("Animation.enable");
await b.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
await b.click(".buy-now");
// the field is in the new page, and the fade is still running: press it now, as a quick client would
let box = null;
for (let t = Date.now(); !box && Date.now() - t < 10000;) {
  box = await b.ev(`(() => {
    const f = document.querySelector('.checkout input[name=name]');
    if (!f || !document.activeViewTransition) return null;
    const r = f.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
}
check(!!box, `${tag}: buy now opens the checkout, with the fade running`);
if (box) {
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  check(!(await b.ev("!!document.activeViewTransition")), `${tag}: the press ended the fade`);
  check(await b.wait("document.activeElement === document.querySelector('.checkout input[name=name]')", 2000), `${tag}: a press during the fade reaches the field`);
}
await sleep(1000);
const n = await b.ev("window.__vt");
check(n === 1, `${tag}: one page transition, not ${n}`);

// inside the site a page's heading arrives with the fade, whole: no rise, no line drawn after it (CON-367)
await b.send("Animation.setPlaybackRate", { playbackRate: 1 });
await b.ev(`[...document.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/fr/catalogue")?.click()`);
await b.wait("location.pathname === '/fr/catalogue' && !document.activeViewTransition", 8000);
const head = await b.ev(`(() => {
  const block = document.querySelector("main h1")?.closest("[data-reveal]");
  const span = block?.querySelector(".t-line > span");
  return { nav: document.documentElement.hasAttribute("data-nav"), moving: block ? block.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length : -1, rise: span ? getComputedStyle(span).transform : "none" };
})()`);
check(head.nav && head.moving === 0 && head.rise === "none", `${tag}: the catalogue's heading is whole when the fade ends (${JSON.stringify(head)})`);

process.exit(done() ? 1 : 0);

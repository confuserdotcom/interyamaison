// A link opens the next page at its top, not at the depth of the page before (CON-289).
// With smooth scrolling on the whole page, Next's jumps on a new page glided, stopped each other and
// left the visitor on the footer. So this test never sets scroll-behavior itself: it would hide the fault.
// Also: Back returns to where the visitor was, and a catalogue filter keeps its place.
// usage: node scripts/e2e/open-at-top.mjs http://localhost:3112 1440 900
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
const b = await open(+w, +h);
const { check, done } = checker();
const y = () => b.ev("Math.round(scrollY)");
const path = () => b.ev("location.pathname + location.search");

/** where the page comes to rest: the same height three times in a row */
async function rest() {
  let last = await y(), same = 0;
  for (let t = Date.now(); same < 3 && Date.now() - t < 6000;) {
    await sleep(150);
    const now = await y();
    same = now === last ? same + 1 : 0;
    last = now;
  }
  return last;
}
/** a real press on the first visible link to `href` inside `scope`, brought to the middle of the screen first */
async function press(scope, href) {
  const at = await b.ev(`(()=>{
    const a=[...document.querySelectorAll(${JSON.stringify(scope)}+' a')].find((x)=>x.getAttribute('href')===${JSON.stringify(href)}&&x.getClientRects().length);
    if(!a)return null;
    a.scrollIntoView({block:'center',behavior:'instant'});
    const r=a.getBoundingClientRect();
    return {x:r.left+Math.min(r.width/2,60),y:r.top+Math.min(r.height/2,60)};
  })()`);
  if (!at) return null;
  await sleep(300);
  const from = await y();
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
  return from;
}

try {
  for (const [from, to] of [["/fr", "/fr/atelier"], ["/fr/catalogue", "/fr/contact"], ["/fr/faq", "/fr/livraison"], ["/en/contact", "/en/showroom"]]) {
    await b.go(base + from);
    await sleep(800);
    const deep = await press("footer", to);
    const opened = await b.wait(`location.pathname === ${JSON.stringify(to)}`, 8000);
    check(deep > 300 && opened, `${w}: from the bottom of ${from} (${deep} px down), the link opens ${to}`);
    const end = await rest();
    check(end <= 2, `${w}: ${to} opens at its top (${end} px)`);
    if (from === "/fr/catalogue") {
      await b.ev("history.back()");
      await b.wait(`location.pathname === ${JSON.stringify(from)}`, 8000);
      const back = await rest();
      check(Math.abs(back - deep) < 150, `${w}: Back returns to where the visitor was (${back} px, was ${deep})`);
    }
  }

  await b.go(`${base}/fr/catalogue`);
  await sleep(800);
  const card = await b.ev("[...document.querySelectorAll('main a[href*=\"/produit/\"]')].at(-1).getAttribute('href')");
  const down = await press("main", card);
  await b.wait(`location.pathname === ${JSON.stringify(card)}`, 8000);
  const top = await rest();
  check(down > 300 && top <= 2, `${w}: the last product of the catalogue opens at its top (${top} px, from ${down})`);

  await b.go(`${base}/fr/catalogue`);
  await sleep(800);
  const filter = await b.ev("[...document.querySelectorAll('main a[href*=\"/fr/catalogue/\"]')].find((a)=>a.getClientRects().length)?.getAttribute('href')");
  const was = await press("main", filter);
  await b.wait(`(location.pathname + location.search) === ${JSON.stringify(filter)}`, 8000);
  const stays = await rest();
  check(Math.abs(stays - was) < 60, `${w}: the filter ${await path()} keeps its place (${stays} px, was ${was})`);
} finally {
  await b.close();
}
process.exit(done() ? 1 : 0);

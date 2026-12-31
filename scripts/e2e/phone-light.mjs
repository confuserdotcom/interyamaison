// What a phone gets in place of the mouse (CON-167): the card in the middle of the screen shows its other light, one row
// at a time, in both themes; the order bar shows the price from the first screen with nothing printed over it; the product
// photos have their thumbnails. Needs no database.
//   node scripts/e2e/phone-light.mjs http://localhost:3112 390 844 [shots-folder]
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "390", H = "844", shots] = process.argv.slice(2);
const { check, done } = checker(), tag = `${W}px`;
/** a finger, not a mouse: headless Chrome says it has a mouse even at a phone's size */
const touch = async (b, calm) => {
  await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await b.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }, { name: "prefers-reduced-motion", value: calm ? "reduce" : "no-preference" }] });
};
const shot = (b, name) => (shots ? b.shot(`${shots}/${W}-${name}.png`, { full: false }) : undefined);
const lights = `[...document.querySelectorAll(".pcard-img")].map((el) => +getComputedStyle(el.querySelector(".evening-shade")).opacity)`;

const b = await open(+W, +H);
try {
  await touch(b);
  await b.go(`${base}/fr/catalogue`, { wait: 1500 });
  check(await b.ev(`matchMedia("(hover: none)").matches || matchMedia("(pointer: coarse)").matches`), `${tag}: the page sees a touch screen`);
  const row = async (n, calm) => { await b.ev(`document.querySelectorAll(".pcard-img")[${n}].scrollIntoView({ block: "center", behavior: "instant" })`); if (!calm) await b.wait(`document.querySelectorAll(".pcard-img")[${n}].hasAttribute("data-lit")`, 8000); await sleep(1300); return b.ev(lights); };
  let l = await row(8);
  check(l[8] === 1 && l[9] === 1, `${tag}: the two photos in the middle are in evening light`);
  check(l.filter(Boolean).length === 2, `${tag}: and only those (${l.filter(Boolean).length})`);
  await shot(b, "row");
  l = await row(12);
  check(l[12] === 1 && l[8] === 0 && l.filter(Boolean).length === 2, `${tag}: scrolling on moves the light to the next photos`);
  await b.ev(`document.documentElement.dataset.appearance = "dark"`); await sleep(1300);
  l = await b.ev(lights);
  check(l[12] === 0 && l[13] === 0 && l.filter((x) => x === 0).length === 2, `${tag}: on the dark site it is the other way round`);
  await shot(b, "row-dark");
  const prices = await b.ev(`[...document.querySelectorAll(".cgrid .pcard-price")].filter((e) => e.getClientRects().length && e.scrollHeight > 30).map((e) => e.textContent)`);
  check(!prices.length, `${tag}: every price stays on one line (${prices})`);

  // the mirrors of the home page slide sideways: one at a time
  await b.ev(`document.documentElement.dataset.appearance = "light"`);
  await b.go(`${base}/fr`, { wait: 1500 });
  await b.ev(`document.querySelector(".shelf-link .pic").scrollIntoView({ block: "center", behavior: "instant" })`); await sleep(1300);
  const shelf = `[...document.querySelectorAll(".shelf-link")].map((e) => e.hasAttribute("data-lit"))`;
  const first = await b.ev(shelf);
  check(first[0] && first.filter(Boolean).length === 1, `${tag}: the home page's mirror in the centre is lit, alone`);
  await shot(b, "shelf");
  await b.ev(`document.querySelectorAll(".shelf-card")[1].scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" })`); await sleep(1300);
  const next = await b.ev(shelf);
  check(next[1] && next.filter(Boolean).length === 1, `${tag}: sliding to the next mirror moves the light`);

  await b.go(`${base}/fr/produit/miroir-rond-led`, { wait: 2000 });
  const bar = `document.querySelector(".sticky-buy")`;
  check(await b.wait(`${bar}?.matches("[data-on]")`), `${tag}: the price and the order button are on the first screen`);
  await sleep(600); await shot(b, "product");
  const thumbs = await b.ev(`[...document.querySelectorAll(".gal-rail button")].map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.right]; })`);
  check(thumbs.length > 1 && thumbs.every(([w, h, right]) => w >= 44 && h >= 44 && right <= +W), `${tag}: the thumbnails show and fit a finger (${thumbs.length})`);
  await b.ev(`document.querySelectorAll(".gal-rail button")[1].click()`); await sleep(1100);
  check(await b.ev(`(() => { const t = document.querySelector(".gal-track"); return Math.round(t.scrollLeft / t.clientWidth) === 1; })()`), `${tag}: a thumbnail opens its photo`);
  await b.ev(`document.querySelector(".buy-now").scrollIntoView({ block: "center", behavior: "instant" })`); await sleep(700);
  check(await b.ev(`!${bar}.matches("[data-on]")`), `${tag}: the bar leaves while the main button is on screen`);
  const clean = [];
  for (const y of [1600, 2200, 2800, 3400, 4000]) {
    await b.ev(`window.scrollTo({ top: ${y}, behavior: "instant" })`); await sleep(600);
    // every point of the bar belongs to the bar
    clean.push(await b.ev(`(() => { const r = ${bar}.getBoundingClientRect(); return ${bar}.matches("[data-on]") && [8, 40, 90, 140].every((x) => [10, 28, 50].every((dy) => ${bar}.contains(document.elementFromPoint(x, r.top + dy)))); })()`));
  }
  check(clean.every(Boolean), `${tag}: nothing is printed over the bar on the way down (${clean})`);
  await shot(b, "bar");
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag}: nothing widens the page`);

  await touch(b, true);
  await b.go(`${base}/fr/catalogue`, { wait: 1500 });
  l = await row(8, true);
  check(l.every((x) => x === 0), `${tag}: with reduced motion the photos keep still`);
  check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
} finally { b.close(); }
process.exit(done() ? 1 : 0);

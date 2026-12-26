// The next page's photo starts downloading when a visitor reaches for the link (CON-366).
// A: with Next's own prefetch blocked, so only the early fetch acts: a touch on a product card
//    adds exactly one preload, a second touch none, a mouse must rest on a card about 80 ms, the
//    keyboard's focus counts, and under Save-Data nothing is fetched ahead.
// B: the site as it is: Next's prefetch of a page already asks for its main photo, so the early
//    fetch must not ask twice; the touched card's page shows the photo that was fetched, and no
//    photo downloads twice on the way.
// usage: node scripts/e2e/early-photo.mjs http://localhost:3112 390 844
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "390", h = "844"] = process.argv.slice(2);
const tag = `${w}`;
const b = await open(+w, +h);
const { check, done } = checker();

const PRELOADS = `[...document.head.querySelectorAll('link[rel=preload][as=image]')].map((l) => l.getAttribute('imagesrcset') || l.href)`;
const count = () => b.ev(`${PRELOADS}.length`);
const nth = (i) => `document.querySelectorAll(".cgrid a.pcard")[${i}]`;
const reach = (i, type, pointerType) => b.ev(`(() => {
  const a = ${nth(i)};
  if (!a) return false;
  a.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { bubbles: true, pointerType: ${JSON.stringify(pointerType)} }));
  return true;
})()`);

// A: the early fetch alone
await b.send("Network.enable");
// a background test tab gets no focus events unless told it has the focus
await b.send("Emulation.setFocusEmulationEnabled", { enabled: true });
await b.send("Network.setBlockedURLs", { urls: ["*_rsc=*"] });
await b.go(`${base}/fr/catalogue/miroirs`);
await b.ready(".cgrid a.pcard");
await sleep(800);
const n = await b.ev(`document.querySelectorAll(".cgrid a.pcard").length`);
check(n >= 4, `${tag}: the catalogue shows at least 4 cards (${n})`);

let c0 = await count();
await reach(0, "pointerdown", "touch");
await sleep(100);
const added = await b.ev(`${PRELOADS}.slice(${c0})`);
const want = await b.ev(`${nth(0)}.getAttribute("data-arrive").split("|")[0]`);
check(added.length === 1 && added[0].includes(encodeURIComponent(want)), `${tag}: a touch on a card adds exactly one preload, of its photo (${added.length})`);
check(await b.ev(`document.head.querySelector('link[rel=preload][as=image][imagesizes="(min-width:901px) 52vw, 100vw"]')?.getAttribute("fetchpriority") === "high"`), `${tag}: with the product gallery's sizes, at high priority`);
await reach(0, "pointerdown", "touch");
await sleep(100);
check((await count()) === c0 + 1, `${tag}: a second touch on the same card adds none`);

c0 = await count();
await reach(1, "pointerover", "mouse");
await sleep(30);
await b.ev(`${nth(1)}.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: document.body })); true`);
await sleep(150);
check((await count()) === c0, `${tag}: a mouse passing over a card fetches nothing`);
await reach(1, "pointerover", "touch");
await sleep(150);
check((await count()) === c0, `${tag}: a touch passing over a card (no press) fetches nothing`);
await reach(1, "pointerover", "mouse");
await sleep(150);
check((await count()) === c0 + 1, `${tag}: a mouse resting 80 ms on a card fetches its photo`);

c0 = await count();
await b.ev(`${nth(2)}.focus(); true`);
await sleep(100);
check((await count()) === c0 + 1, `${tag}: focus on a card fetches its photo`);

await b.ev(`Object.defineProperty(navigator, "connection", { configurable: true, get: () => ({ saveData: true, effectiveType: "4g" }) }); true`);
c0 = await count();
await reach(3, "pointerdown", "touch");
await sleep(150);
check((await count()) === c0, `${tag}: under Save-Data a touch fetches nothing ahead`);
await b.ev(`Object.defineProperty(navigator, "connection", { configurable: true, get: () => ({ saveData: false, effectiveType: "2g" }) }); true`);
await reach(3, "pointerdown", "touch");
await sleep(150);
check((await count()) === c0, `${tag}: on 2G a touch fetches nothing ahead`);

// B: the site as it is
await b.send("Network.setBlockedURLs", { urls: [] });
await b.go(`${base}/fr/catalogue/miroirs`);
await sleep(1500);
const once = await b.ev(`(() => {
  const seen = {};
  for (const l of document.head.querySelectorAll('link[rel=preload][as=image]')) {
    const k = (l.getAttribute("imagesrcset") || l.href) + "|" + l.getAttribute("imagesizes");
    seen[k] = (seen[k] || 0) + 1;
  }
  return Object.values(seen).filter((v) => v > 1).length;
})()`);
check(once === 0, `${tag}: no photo is asked for twice in the head`);
await reach(0, "pointerdown", "touch");
await sleep(100);
const href = await b.ev(`${nth(0)}.getAttribute("href")`);
const fetched = await b.ev(`${PRELOADS}.filter((s) => s.includes(encodeURIComponent(${nth(0)}.getAttribute("data-arrive").split("|")[0])) && document.head.querySelector('link[imagesrcset="' + s + '"]')?.getAttribute("imagesizes") === "(min-width:901px) 52vw, 100vw")`);
check(fetched.length === 1, `${tag}: the touched card's page photo is asked for once (${fetched.length})`);
await b.ev(`${nth(0)}.click(); true`);
await b.wait(`location.pathname === ${JSON.stringify(href)} && !document.activeViewTransition && !!document.querySelector(".gal-track img[fetchpriority=high]")?.complete`, 10000);
await sleep(300);
const main = await b.ev(`(() => {
  const img = document.querySelector(".gal-track img[fetchpriority=high]");
  return { srcset: img.getAttribute("srcset"), url: img.currentSrc, n: performance.getEntriesByType("resource").filter((e) => e.name === img.currentSrc).length };
})()`);
check(fetched[0] === main.srcset, `${tag}: the product page shows the photo that was fetched ahead`);
check(main.n <= 1, `${tag}: the product's photo downloads once (${main.n} for ${main.url})`);
const twice = await b.ev(`(() => {
  const seen = {};
  for (const e of performance.getEntriesByType("resource")) if (e.name.includes("/_next/image")) seen[e.name] = (seen[e.name] || 0) + 1;
  return Object.entries(seen).filter(([, k]) => k > 1).map(([u]) => u);
})()`);
check(twice.length === 0, `${tag}: no photo downloads twice on the way (${twice.join(", ")})`);

process.exit(done() ? 1 : 0);

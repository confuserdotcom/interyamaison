// Taps made before the page is ready (CON-429, CON-431). The server draws the buttons, so they look ready
// while React is still loading: a tap then was lost, and the client found an empty cart or a dead menu.
// Every script file is held back here, the client taps, then the scripts arrive: the tap must be carried
// out, exactly once. The buy box, the phone's menu and filters, the hearts, the gallery, the advisor and
// the pro form (sent early, it used to reload the page with the client's phone number in the address).
// The form needs the local database: its request must really be stored, not taken for a robot's.
// usage: node scripts/e2e/early-tap.mjs http://localhost:3112 390 844
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "390", h = "844"] = process.argv.slice(2);
const phone = +w < 600;
const { check, done } = checker();
const SLUG = "miroir-organique-laiton";
const cart = `JSON.parse(localStorage.getItem("interya-cart-v1") ?? "[]")`;
const own = (s) => `Object.keys(document.querySelector(${JSON.stringify(s)}) ?? {}).some((k) => k.startsWith("__reactFiber$"))`;

const b = await open(+w, +h);
if (phone) await b.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
let holding = false, held = [];
b.on("Fetch.requestPaused", (p) => { if (holding) held.push(p.requestId); else void b.send("Fetch.continueRequest", { requestId: p.requestId }); });
await b.send("Fetch.enable", { patterns: [{ urlPattern: "*/_next/static/*.js*", requestStage: "Request" }] });
await b.send("Network.enable");
await b.send("Network.setCacheDisabled", { cacheDisabled: true });

/** a page as the server drew it, its scripts still on the way; `store` is what this browser already keeps */
let button = ".buy-add";
async function early(path = `/fr/produit/${SLUG}`, sel = ".buy-add", store = {}) {
  button = sel;
  // a page of the site with no script held, only to set the browser's storage
  holding = false;
  await b.go(`${base}/fr/legal`, { wait: 0 });
  await b.wait(`location.pathname === "/fr/legal" && document.readyState === "complete"`, 20000);
  await b.ev(`(() => { localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v); })()`);
  holding = true; held = [];
  await b.go(base + path, { wait: 0 });
  const drawn = await b.wait(`!!document.querySelector(${JSON.stringify(sel)})`, 15000);
  await sleep(500);
  return drawn && held.length > 0 && !(await b.ev(own(sel)));
}
/** a finger on the phone, the mouse on a desktop, in the middle of the element */
async function tap(js) {
  const at = await b.ev(`(() => { const e = ${js}; if (!e) return null; e.scrollIntoView({ block: "center", behavior: "instant" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!at) throw new Error(`nothing to tap: ${js}`);
  await sleep(100);
  if (phone) {
    await b.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await b.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  await sleep(400);
}
const el = (s) => `document.querySelector(${JSON.stringify(s)})`;
const opacity = `Number(getComputedStyle(${el(".buy-add")}).opacity)`;
const quantities = `${cart}.map((l) => l.qty).join()`;
async function arrive() {
  holding = false;
  for (const requestId of held.splice(0)) await b.send("Fetch.continueRequest", { requestId });
  await b.wait(own(button), 20000);
}

// 1. one tap, one piece
check(await early(), `${w}: the button is drawn while its scripts are still on the way`);
await tap(el(".buy-add"));
check((await b.ev(`${cart}.length`)) === 0, `${w}: nothing in the cart yet`);
check((await b.ev(opacity)) < 0.7, `${w}: the button dims, so the tap was felt`);
await arrive();
check(await b.wait(`${cart}.length === 1`, 8000), `${w}: once ready, the piece is in the cart`);
await sleep(1500);
check((await b.ev(quantities)) === "1", `${w}: exactly once`);
check((await b.ev(opacity)) === 1, `${w}: the button is no longer dimmed`);
await tap(el(".buy-add"));
check((await b.ev(quantities)) === "2", `${w}: a tap after that adds one more, as always`);

// 2. impatient taps, with another size and two more pieces picked first
check(await early(), `${w}: again, before the scripts`);
const sizes = `[...document.querySelectorAll(".buybox input[name=variant]")]`;
check((await b.ev(`${sizes}.length`)) > 1, `${w}: the piece comes in several sizes`);
await tap(`${sizes}.at(-1).closest("label")`);
await tap(el(".buybox .qty button:last-of-type"));
await tap(el(".buybox .qty button:last-of-type"));
for (let n = 0; n < 3; n++) await tap(el(".buy-add"));
await arrive();
check(await b.wait(`${cart}.length === 1`, 8000), `${w}: three impatient taps make one line`);
await sleep(1500);
const line = await b.ev(`(() => { const [l] = ${cart}; return l && { qty: l.qty, total: l.qty * l.unit, variant: l.variant }; })()`);
check(line?.qty === 3, `${w}: with the quantity picked early (${line?.qty})`);
check(await b.ev(`${sizes}.at(-1).checked`), `${w}: the size picked early stays picked`);
const shown = await b.ev(`${el(".buy-price-wrap")}.textContent.replace(/[^0-9]+/g, "")`);
check(!!line && shown.startsWith(String(line.total)), `${w}: at the price the page shows (${line?.total} in ${shown})`);
await tap(`${sizes}[0].closest("label")`);
await tap(el(".buy-add"));
const variants = await b.ev(`${cart}.map((l) => l.variant)`);
check(variants?.length === 2 && variants[0] !== variants[1], `${w}: and it was that size in the cart, not the first one (${variants})`);

// 3. "order now" goes to the checkout with the piece
check(await early(), `${w}: once more, before the scripts`);
await tap(el(".buy-now"));
await arrive();
check(await b.wait(`location.pathname === "/fr/commande"`, 15000), `${w}: an early "order now" opens the checkout`);
check((await b.ev(quantities)) === "1", `${w}: with the piece in it, once`);

// 4. the gallery opens the photo tapped
check(await early(undefined, ".gal-zoom"), `${w}: the product photo, before the scripts`);
await tap(el(".gal-zoom"));
await arrive();
check(await b.wait(`!!document.querySelector("dialog[open]")`, 8000), `${w}: an early tap on the photo opens it full screen`);

// 5. the hearts: an early tap keeps the piece, and never takes out one already kept
const favs = `JSON.parse(localStorage.getItem("interya-favs-v1") ?? "[]").map((f) => f.slug)`;
const heart = `.fav-heart[data-fav="${SLUG}"]`;
check(await early("/fr/catalogue", heart), `${w}: the catalogue's hearts, before the scripts`);
await tap(el(heart));
await arrive();
check(await b.wait(`${favs}.join() === "${SLUG}"`, 8000), `${w}: an early tap on a heart keeps the piece`);
const saved = await b.ev(`localStorage.getItem("interya-favs-v1")`);
await early("/fr/catalogue", heart, { "interya-favs-v1": saved });
await tap(el(heart));
await arrive();
await sleep(1500);
check((await b.ev(`${favs}.join()`)) === SLUG && (await b.ev(`${el(heart)}.getAttribute("aria-pressed")`)) === "true", `${w}: on a piece already kept, it stays kept`);

// 6. the phone's menu and filters
if (phone) {
  check(await early("/fr", ".menu-btn"), `${w}: the menu button, before the scripts`);
  await tap(el(".menu-btn"));
  await tap(el(".menu-btn"));
  await arrive();
  check(await b.wait(`!!document.querySelector(".site-menu[data-open]")`, 8000), `${w}: two early taps on the menu open it, and it stays open`);
  check(await early("/fr/catalogue", ".fsheet-open"), `${w}: the filters button, before the scripts`);
  await tap(el(".fsheet-open"));
  await arrive();
  check(await b.wait(`!!document.querySelector(".fsheet[open]")`, 8000), `${w}: an early tap on the filters opens them`);
}

// 7. the advisor, where it is switched on
if (await early("/fr/catalogue", ".ai-open")) {
  await tap(el(".ai-open"));
  await arrive();
  check(await b.wait(`${el(".ai-open")}.getAttribute("aria-expanded") === "true"`, 8000), `${w}: an early tap on the advisor opens it`);
}

// 8. the pro form, filled and sent before the scripts: stored once, nothing in the address
check(await early("/fr/contact", "[data-pro-form]"), `${w}: the pro form, before the scripts`);
await b.ev(`(() => {
  const f = document.querySelector("[data-pro-form]"), set = (n, v) => { f.elements.namedItem(n).value = v; };
  set("name", "Test tôt"); set("phone", "0612345678"); set("message", "Un miroir pour un salon de coiffure");
  f.elements.namedItem("business").selectedIndex = 1; f.elements.namedItem("consent").checked = true;
})()`);
await sleep(2500);
await tap(el("[data-pro-form] button[type=submit]"));
await sleep(500);
check((await b.url()) === "/fr/contact", `${w}: the page does not reload with the form in its address (${(await b.url()).slice(0, 40)})`);
await arrive();
check(await b.wait("!!document.querySelector('[data-request-sent]')", 15000), `${w}: the early form is sent once the page is ready`);
const number = await b.ev("document.querySelector('[data-request-sent]')?.dataset.requestSent");
check(!!number, `${w}: and stored with a number, not dropped as a robot's (${number || "no number"})`);

const mismatch = b.errors.filter((e) => /hydrat|#418|#425/i.test(e));
check(mismatch.length === 0, `${w}: React finds the page as the server drew it ${mismatch.join(" | ")}`);
b.close();
process.exit(done() ? 1 : 0);

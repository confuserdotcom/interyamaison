// The public service worker (ADR 0032, CON-381): it keeps code and photos on the phone, never a page or a price.
//
// Needs a build made with the worker switched on, and the local database:
//   NEXT_PUBLIC_SW_ENABLED=1 npx next build && npx next start -p 3112
//   DEV_ROOT=con-381 node scripts/db/dev-root.mjs
//   DEV_ROOT=con-381 node scripts/e2e/service-worker.mjs http://localhost:3112 390 844   (and 1440 900)
// It proves, at the size given:
//   - a second visit draws the code and the photos from the worker, and never a page or React's page data;
//   - the price guard: the admin changes a price (the shop cache is refreshed) while a client with the worker
//     has the product open; the cart and the checkout it reaches without reloading show the new price, the
//     order is stored at it, and the product page and the catalogue show it too. A browser with no worker
//     says what the price is. Fails if the worker ever answers a page;
//   - after the admin signs out in that browser, the worker's caches hold nothing but code and photos.
// The product's prices are put back through the admin, so the shop cache is refreshed again.
// With "router-cache" after the size: the same change while the client keeps the product page open and
// goes on to the cart and the checkout without reloading. That is Next's client cache, not the worker:
// the cart and the checkout ask for their prices again when they open (CON-418, also in price-change.mjs).
//
// The off switch, as one visitor across two builds (same port, same profile):
//   NEXT_PUBLIC_SW_ENABLED=1 build + start;  node scripts/e2e/service-worker.mjs http://localhost:3112 plant /tmp/sw-visitor
//   plain build + start (no NEXT_PUBLIC_SW_ENABLED);  node scripts/e2e/service-worker.mjs http://localhost:3112 gone /tmp/sw-visitor
import { rmSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base = "http://localhost:3112", a = "390", b2 = "844"] = process.argv.slice(2);
const { check, done } = checker();
const PREFIX = "interya-sw-";
const SLUG = "miroir-organique-laiton";
const norm = (s) => (s ?? "").replace(/\s+/g, " ").trim();
const digits = (s) => Number(String(s ?? "").replace(/[^0-9]/g, ""));

const swText = await (await fetch(`${base}/sw.js`)).text();
const swOn = /keeps code and photos on the phone/.test(swText);

/** waits until the public worker controls the page (it registers after load, then claims the page) */
const controlled = (b) => b.wait("!!navigator.serviceWorker.controller && new URL(navigator.serviceWorker.controller.scriptURL).pathname === '/sw.js'", 20000);
/** scrolls the page down and back so every lazy photo is asked for */
const scrollAll = (b) => b.ev("(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.7) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); return true; })()");
/** every URL in the worker's caches, with what it holds */
const inventory = (b) => b.ev(`(async () => { const out = []; for (const k of await caches.keys()) { if (!k.startsWith('${PREFIX}')) continue; const c = await caches.open(k); for (const r of await c.keys()) { const res = await c.match(r); out.push({ cache: k, url: r.url, type: res.headers.get('content-type') || '' }); } } return out; })()`);
/** a cache entry the allowlist permits: code, or a photo through the optimizer; never a page, data or a private file */
const allowed = (e) => {
  const u = new URL(e.url);
  if (/text\/html|text\/x-component|application\/json/.test(e.type)) return false;
  if (u.searchParams.has("_rsc")) return false;
  if (u.pathname.startsWith("/_next/static/")) return true;
  if (u.pathname !== "/_next/image") return false;
  const src = u.searchParams.get("url") ?? "";
  return /^\/(photos|catalog|brand)\//.test(src) || /\/storage\/v1\/object\/public\/products\/[a-z0-9-]+\/[a-z]+-[0-9a-f]{12}\.(jpg|png|webp)$/.test(src);
};
const ourWorkers = (b) => b.ev("(async () => (await navigator.serviceWorker.getRegistrations()).filter((r) => { const s = (r.active || r.waiting || r.installing)?.scriptURL; return s && new URL(s).pathname === '/sw.js'; }).length)()");
const ourCaches = (b) => b.ev(`(async () => (await caches.keys()).filter((k) => k.startsWith('${PREFIX}')))()`);

// ---- the off switch, across two builds ----
if (a === "plant" || a === "gone") {
  const profile = b2;
  if (!profile) throw new Error("give a profile folder: … plant /tmp/sw-visitor");
  const b = await open(390, 844, { keep: profile });
  try {
    if (a === "plant") {
      check(swOn, "plant: this build has the worker switched on (/sw.js keeps files)");
      await b.go(`${base}/fr/catalogue`);
      check(await controlled(b), "plant: the worker controls the page");
      await b.go(`${base}/fr/produit/${SLUG}`);
      await scrollAll(b);
      await sleep(1500);
      check((await ourCaches(b)).length >= 2, `plant: the worker kept code and photos (${(await ourCaches(b)).join(", ")})`);
      check((await inventory(b)).length > 5, `plant: files are in its caches (${(await inventory(b)).length})`);
    } else {
      check(!swOn && /unregisters itself/.test(swText), "gone: this build serves the off switch at /sw.js");
      // read from DevTools before any page opens: opening one already lets the browser fetch the off switch
      const regs = new Map();
      b.on("ServiceWorker.workerVersionUpdated", (p) => { for (const v of p.versions) if (new URL(v.scriptURL).pathname === "/sw.js") regs.set(v.registrationId, v.status); });
      await b.send("ServiceWorker.enable");
      await sleep(1000);
      // DevTools watching the worker can keep it alive: stop watching before the visit that removes it
      await b.send("ServiceWorker.disable");
      // (its caches can't be read without opening a page; "plant" checked them in this same profile)
      check(regs.size === 1, `gone: the visitor comes back with the worker from the earlier build (${regs.size})`);
      await b.go(`${base}/fr`);
      // the page open while it unregisters is still its client (the old worker may even keep a late photo
      // again), so the visitor is clean from the next page on, as ADR 0032 says
      await sleep(3000);
      await b.go(`${base}/fr/catalogue`);
      check(!(await b.ev("!!navigator.serviceWorker.controller")), "gone: the next page is not controlled by any worker");
      check((await ourWorkers(b)) === 0 && (await ourCaches(b)).length === 0, "gone: from the next page the worker is unregistered and nothing it kept is left");
    }
  } finally {
    b.close();
    if (a === "gone") rmSync(profile, { recursive: true, force: true });
  }
  process.exit(done() ? 1 : 0);
}

// ---- the worker on: a second visit, the price guard, the admin sign-out ----
// "router-cache" as 4th argument: the same price change while the client keeps the product page open and
// moves on without reloading (Next's client cache, no worker involved). Fixed by CON-418.
const routerCache = process.argv[5] === "router-cache";
const w = Number(a), h = Number(b2), tag = `${w}px${routerCache ? " open tab" : ""}`;
if (!swOn) { console.log("FAIL /sw.js is the off switch: build with NEXT_PUBLIC_SW_ENABLED=1 (see the header of this script)"); process.exit(1); }
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const row = ok(await svc.from("products").select("id, data").eq("slug", SLUG).single());
const original = row.data;
const was = original.variants.map((v) => v.price);

const c = await open(w, h); // the returning client, with the worker
const admin = await open(1440, 900);
let changed = false;

const pdpPrice = (b) => b.ev("document.querySelector('.buy-price-wrap .sr-only')?.textContent ?? ''").then(norm);
const cardPrice = (b) => b.ev(`document.querySelector('a.pcard[href$="/produit/${SLUG}"] .pcard-meta')?.textContent ?? ''`).then(norm);
// the line shows its price twice (for the eye and for a screen reader): read the screen reader's
const cartPrice = (b) => b.ev("document.querySelector('.line-price .sr-only')?.textContent ?? document.querySelector('.line-price')?.textContent ?? ''").then(norm);

/** the admin sets the product's size prices and confirms the before and after; the command refreshes the shop cache */
async function setPrices(prices) {
  await admin.go(`${base}/admin/produits/${SLUG}`, { wait: 0 });
  if (!(await admin.wait("!!document.querySelector('[data-product-editor] [data-row-table=sizes]')", 20000))) throw new Error(`the product editor did not open (at ${await admin.url()})`);
  // typed before the editor has hydrated, a price is wiped again: type once more until the save bar shows
  for (let n = 0; n < 3 && !(await admin.ev("!!document.querySelector('[data-product-save]')")); n++) {
    await sleep(n ? 1500 : 500);
    for (const [i, p] of prices.entries()) await admin.fill(`[data-row-table=sizes] [data-row]:nth-of-type(${i + 1}) [data-size-price]`, String(p));
    await admin.wait("!!document.querySelector('[data-product-save]')", 5000);
  }
  await admin.click("[data-product-save]");
  await admin.wait("!!document.querySelector('[data-price-confirm]')", 10000);
  await admin.click("[data-price-confirm]");
  await admin.wait("!document.querySelector('[data-product-save]')", 15000);
  const stored = ok(await svc.from("products").select("data").eq("id", row.id).single()).data.variants.map((v) => v.price);
  return stored.join() === prices.join();
}
async function putBack() {
  if (!changed) return;
  changed = false;
  const back = await setPrices(was).catch((e) => { console.log(`  ${e.message}`); return false; });
  if (!back) ok(await svc.from("products").update({ data: original }).eq("id", row.id).select("id"));
  check(back, `${tag}: the prices are put back through the admin, so the shop cache is fresh again (${was.join(", ")})`);
}

/** places the order from the checkout open in `b`; returns the subtotal the server stored, in DH */
async function order(b) {
  await b.fill("input[name=name]", "Test Worker");
  await b.fill("input[name=phone]", "0612345678");
  await b.fill("input[name=address]", "Rue des tests");
  await b.click("input[name=payment][value=transfer]");
  await b.click(".checkout-sum .btn");
  await b.wait("/^\\/fr\\/commande\\/INT-/.test(location.pathname)", 15000);
  const stored = ok(await svc.from("shop_orders").select("subtotal_c").eq("ref", (await b.url()).split("/").pop()).maybeSingle());
  return stored ? stored.subtotal_c / 100 : null;
}

try {
  // first visit: the worker registers after load and keeps what the pages ask for
  await c.go(`${base}/fr/catalogue`);
  check(await controlled(c), `${tag}: the worker registers and controls the page`);
  await scrollAll(c);
  await c.go(`${base}/fr/produit/${SLUG}`);
  await scrollAll(c);
  await sleep(1500);
  const kept = await inventory(c);
  check(kept.some((e) => new URL(e.url).pathname.startsWith("/_next/static/")) && kept.some((e) => new URL(e.url).pathname === "/_next/image"), `${tag}: it kept code and photos (${kept.length} files)`);
  check(kept.every(allowed), `${tag}: it kept nothing but code and photos (${kept.filter((e) => !allowed(e)).map((e) => e.url).slice(0, 3).join(", ")})`);

  if (!routerCache) {
    // second visit: code and photos come from the worker, the page and its data from the network
    const seen = [];
    await c.send("Network.enable");
    c.on("Network.responseReceived", (p) => seen.push({ url: p.response.url, sw: !!p.response.fromServiceWorker, type: p.type, rsc: /text\/x-component/.test(p.response.mimeType) }));
    for (const path of ["/fr/catalogue", `/fr/produit/${SLUG}`]) { await c.go(`${base}${path}`); await scrollAll(c); }
    await sleep(800);
    const files = seen.filter((r) => { const u = new URL(r.url); return u.pathname.startsWith("/_next/static/") || (u.pathname === "/_next/image" && /^\/(photos|catalog|brand)\//.test(u.searchParams.get("url") ?? "")); });
    const photos = files.filter((r) => r.url.includes("/_next/image"));
    check(files.length > 5 && photos.length > 0, `${tag}: the second visit asks for code and photos (${files.length}, ${photos.length} photos)`);
    check(files.every((r) => r.sw), `${tag}: every one comes from the worker, none from the network (${files.filter((r) => !r.sw).map((r) => r.url.slice(-60)).slice(0, 3).join(", ")})`);
    const pages = seen.filter((r) => r.type === "Document" || r.rsc || new URL(r.url).searchParams.has("_rsc"));
    check(pages.length >= 2 && pages.every((r) => !r.sw), `${tag}: no page and no page data comes from the worker (${pages.length} seen, ${pages.filter((r) => r.sw).length} from it)`);
    await c.send("Network.disable");
  }

  // the price guard. The client puts the piece in the cart and has seen the catalogue, the cart and the product.
  // `next start` lets the browser show its last copy of a page once more while it fetches a new one
  // (stale-while-revalidate); Vercel tells it to ask every time (max-age=0, must-revalidate). Ask every time
  // here too (CON-418). This is the browser's own cache: the worker still answers, so it is still under test.
  await c.send("Network.enable");
  await c.send("Network.setCacheDisabled", { cacheDisabled: true });
  await c.ev("localStorage.removeItem('interya-cart-v1')");
  await c.go(`${base}/fr/produit/${SLUG}`);
  const before = { pdp: await pdpPrice(c) };
  await c.click(".buy-add");
  await c.go(`${base}/fr/catalogue`);
  before.card = await cardPrice(c);
  await c.go(`${base}/fr/panier`);
  await c.wait("!!document.querySelector('.line-price')", 10000);
  before.cart = await cartPrice(c);
  await c.go(`${base}/fr/produit/${SLUG}`);
  check(!!before.pdp && !!before.card && !!before.cart, `${tag}: prices before (product ${before.pdp}, card ${before.card}, cart ${before.cart})`);

  check(signedIn(await loginAs(admin, base)), `${tag}: the admin signs in`);
  changed = true;
  check(await setPrices(was.map((p) => p + 100)), `${tag}: the admin raises every size by 100 DH and it is stored`);

  // what the price is now, from a browser with no worker
  const truth = await open(w, h);
  await truth.go(`${base}/fr/produit/${SLUG}`);
  const now = { pdp: await pdpPrice(truth) };
  await truth.go(`${base}/fr/catalogue`);
  now.card = await cardPrice(truth);
  truth.close();
  check(digits(now.pdp) > digits(before.pdp) && now.card !== before.card, `${tag}: the new price is live (product ${before.pdp} to ${now.pdp}, card ${before.card} to ${now.card})`);

  check(await controlled(c), `${tag}: the worker still controls the page the client comes back to`);
  if (routerCache) {
    // the client, still on the old product page, goes to the cart and the checkout without reloading
    await c.click(`header a[href="/fr/panier"]`);
    check(await c.wait("location.pathname === '/fr/panier' && !!document.querySelector('.line-price')", 10000), `${tag}: the cart opens from the open product page`);
    check(digits(await cartPrice(c)) === digits(now.pdp), `${tag}: the cart shows the new price (${await cartPrice(c)} / ${now.pdp})`);
    await c.click(`a[href="/fr/commande"]`);
    check(await c.wait("location.pathname === '/fr/commande' && !!document.querySelector('.checkout-sum')", 10000), `${tag}: the checkout opens from the cart`);
    check(norm(await c.ev("document.querySelector('.checkout-sum').textContent")).replace(/\D/g, "").includes(String(digits(now.pdp))), `${tag}: the checkout shows the new price (${now.pdp})`);
    const stored = await order(c);
    check(stored === digits(now.pdp), `${tag}: the order is stored at the new price (${stored} / ${digits(now.pdp)})`);
    await c.go(`${base}/fr/catalogue`);
    await c.click(`a.pcard[href$="/produit/${SLUG}"]`);
    await c.wait(`location.pathname.endsWith('/produit/${SLUG}') && !!document.querySelector('.buy-price-wrap .sr-only')`, 10000);
    check((await pdpPrice(c)) === now.pdp, `${tag}: the product opened from the catalogue shows the new price (${await pdpPrice(c)} / ${now.pdp})`);
  } else {
    // the client comes back with the worker: every page shows the new price, and the order is stored at it
    await c.go(`${base}/fr/produit/${SLUG}`);
    check((await pdpPrice(c)) === now.pdp, `${tag}: the product page shows the new price with the worker (${await pdpPrice(c)} / ${now.pdp})`);
    await c.go(`${base}/fr/catalogue`);
    check((await cardPrice(c)) === now.card, `${tag}: the catalogue shows the new price with the worker (${await cardPrice(c)} / ${now.card})`);
    await c.go(`${base}/fr/panier`);
    await c.wait("!!document.querySelector('.line-price')", 10000);
    check(digits(await cartPrice(c)) === digits(now.pdp), `${tag}: the cart shows the new price with the worker (${await cartPrice(c)} / ${now.pdp})`);
    await c.go(`${base}/fr/commande`);
    await c.wait("!!document.querySelector('.checkout-sum')", 10000);
    check(norm(await c.ev("document.querySelector('.checkout-sum').textContent")).replace(/\D/g, "").includes(String(digits(now.pdp))), `${tag}: the checkout shows the new price with the worker (${now.pdp})`);
    const stored = await order(c);
    check(stored === digits(now.pdp), `${tag}: the order is stored at the new price (${stored} / ${digits(now.pdp)})`);
  }
  await putBack();

  if (!routerCache) {
    // the admin in the same browser, then signed out: the worker kept nothing of it.
    // (After the prices are put back: signing out ends the dev root's other session too.)
    check(signedIn(await loginAs(c, base)), `${tag}: the admin signs in where the worker is`);
    for (const path of ["/admin", "/admin/orders", `/admin/produits/${SLUG}`]) await c.go(`${base}${path}`);
    await sleep(1000);
    await c.click("[data-user-menu]");
    await c.wait("!!document.querySelector('[data-signout]')", 5000);
    await c.click("[data-signout]");
    check(await c.wait("location.pathname.startsWith('/admin/login')", 15000), `${tag}: the admin signs out`);
    const after = await inventory(c);
    const leak = (e) => { const u = new URL(e.url); return /\/admin|\/api\/|\/object\/sign\//.test(u.pathname + (u.searchParams.get("url") ?? "")); };
    check(after.length > 0 && after.every(allowed) && !after.some(leak), `${tag}: after the sign-out the caches hold no admin page, no data and no private file (${after.length} files, ${after.filter((e) => !allowed(e) || leak(e)).length} not allowed)`);
  }
} finally {
  await putBack();
  await c.ev("localStorage.removeItem('interya-cart-v1')").catch(() => {});
  c.close();
  admin.close();
}
const errs = c.errors.filter((e) => !/favicon|Failed to load resource|404 \(Not Found\)/.test(e));
check(errs.length === 0, `${tag}: no script errors (${errs.slice(0, 2).join(" | ")})`);
await sleep(100);
process.exit(done() ? 1 : 0);

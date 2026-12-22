// A price changes while a client has the shop open (CON-418). The cart and the checkout are prerendered,
// and Next keeps a visited or prefetched one in the browser for five minutes, so a client moving on without
// reloading used to read the old price while the order was stored at the new one. Checks that:
//   - the cart and the checkout, reached by a tap from a page opened before the change, show the new price;
//   - a checkout left open shows it when the client comes back to the tab, with what they typed still there;
//   - a price raised while the client looks at the checkout and never leaves it: the order is not sent, the
//     new total is shown, and only the client's second tap stores it, at that total.
// The change goes through the product editor, which is what refreshes the shop cache; prices are put back
// the same way. Local Supabase only; the server needs SUPABASE_SERVICE_ROLE_KEY or no order is stored.
//   DEV_ROOT=con-418 node scripts/db/dev-root.mjs
//   DEV_ROOT=con-418 node scripts/e2e/price-change.mjs http://localhost:3112 390 844
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px`;
const { check, done } = checker();
const SLUG = "miroir-organique-laiton", NAME = `Test Prix ${process.pid}`;

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const find = async () => ok(await svc.from("products").select("id, data").eq("slug", SLUG).maybeSingle());
let row = null, original = null, was = [];

const digits = (s) => Number(String(s ?? "").replace(/\D/g, ""));
const admin = await open(1440, 900);
const c = await open(w, h);
// `next start` lets the browser show its last copy of a page once more while it fetches a new one
// (stale-while-revalidate); Vercel tells it to ask every time (max-age=0, must-revalidate). Ask every
// time here too. Next's own client cache, the one under test, lives in the page and is not touched.
await c.send("Network.enable");
await c.send("Network.setCacheDisabled", { cacheDisabled: true });
let changed = false;

/** what one line, or the checkout's subtotal, says now, in DH */
const CART = "(document.querySelector('.line-price .sr-only') ?? document.querySelector('.line-price'))?.textContent ?? ''";
const SUBTOTAL = "document.querySelector('.checkout-sum dl dd')?.textContent ?? ''";
// the phone sends from its bottom bar, a wide screen from the summary
const SEND = w <= 900 ? ".co-bar .btn" : ".checkout-sum .btn";
/** waits for `js` to read `want`; returns what it reads in the end */
async function reads(js, want, max = 10000) {
  for (let t = 0; t < max && digits(await c.ev(js)) !== want; t += 100) await sleep(100);
  return digits(await c.ev(js));
}

/** the admin types the product's size prices and confirms the before and after */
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
  return ok(await svc.from("products").select("data").eq("id", row.id).single()).data.variants.map((v) => v.price).join() === prices.join();
}

let ref = null;
try {
  check(signedIn(await loginAs(admin, base)), `${tag}: the admin signs in`);

  // a new database (CI's) has no products and the shop shows the built-in ones: import those first
  if (!ok(await svc.from("products").select("id").limit(1)).length) {
    await admin.go(`${base}/admin/produits`);
    await admin.wait("!!document.querySelector('[data-catalogue-empty]')", 15000);
    await admin.click("[data-catalogue-empty] button");
    await admin.wait("!!document.querySelector('[data-product]')", 15000);
  }
  row = await find();
  if (!row) throw new Error(`${SLUG} is not in the catalogue`);
  original = row.data;
  was = original.variants.map((v) => v.price);

  // the client puts the piece in the cart, has seen the cart and the checkout, and is back on the product
  await c.go(`${base}/fr/produit/${SLUG}`);
  await c.click(".buy-add");
  await c.click('header a[href="/fr/panier"]');
  check(await c.wait("location.pathname === '/fr/panier' && !!document.querySelector('.line-price')", 10000), `${tag}: the cart opens`);
  const old = await reads(CART, was[0]);
  check(was.includes(old), `${tag}: the cart shows the price of the day (${old})`);
  const up = old + 100;
  await c.click('.cart-sum a[href="/fr/commande"]');
  await c.wait("location.pathname === '/fr/commande' && !!document.querySelector('.checkout-sum')", 10000);
  await c.ev("history.go(-2)");
  check(await c.wait(`location.pathname === '/fr/produit/${SLUG}'`, 10000), `${tag}: and back on the product page`);

  changed = true;
  check(await setPrices(was.map((p) => p + 100)), `${tag}: the admin raises every size by 100 DH`);

  // on without reloading
  await c.click('header a[href="/fr/panier"]');
  await c.wait("location.pathname === '/fr/panier' && !!document.querySelector('.line-price')", 10000);
  const inCart = await reads(CART, up);
  check(inCart === up, `${tag}: the cart shows the new price (${inCart}, wanted ${up})`);
  await c.click('.cart-sum a[href="/fr/commande"]');
  await c.wait("location.pathname === '/fr/commande' && !!document.querySelector('.checkout-sum')", 10000);
  const atCheckout = await reads(SUBTOTAL, up);
  check(atCheckout === up, `${tag}: the checkout shows the new price (${atCheckout}, wanted ${up})`);

  // the price moves again with the checkout open; the client comes back to the tab
  await c.fill("input[name=name]", NAME);
  const again = up + 100;
  check(await setPrices(was.map((p) => p + 200)), `${tag}: the admin raises them once more, the checkout is open`);
  await c.ev("document.dispatchEvent(new Event('visibilitychange'))");
  const left = await reads(SUBTOTAL, again);
  check(left === again, `${tag}: back on the tab, the open checkout shows the new price (${left}, wanted ${again})`);
  check((await c.ev("document.querySelector('input[name=name]').value")) === NAME, `${tag}: and keeps what the client typed`);

  await c.fill("input[name=phone]", "0612345678");
  await c.fill("input[name=address]", "Rue des tests");
  await c.click("input[name=payment][value=transfer]");
  // once more, and this time nothing tells the open page: only the order's own answer can
  const before = digits(await c.ev("document.querySelector('[data-total]').dataset.total"));
  check(await setPrices(was.map((p) => p + 300)), `${tag}: the admin raises them a third time, the client stays on the page`);
  check(digits(await c.ev(SUBTOTAL)) === again, `${tag}: the page still shows the price before it (${again})`);
  await c.click(SEND);
  check(await c.wait("!!document.querySelector('[data-raised]')", 15000), `${tag}: the order is held and the client told`);
  const raised = Number(await c.ev("document.querySelector('[data-raised]')?.dataset.raised"));
  check(raised === before + 100, `${tag}: with the new total (${raised}, wanted ${before + 100})`);
  const orders = async () => ok(await svc.from("shop_orders").select("ref, subtotal_c, total_c").eq("customer_name", NAME));
  check((await orders()).length === 0, `${tag}: nothing is stored yet`);
  // the sentence is on screen, above the phone's bottom bar, and holds the focus for a screen reader
  await sleep(600);
  check(await c.ev("(() => { const n = document.querySelector('[data-raised]'), r = n.getBoundingClientRect(), bar = document.querySelector('.co-bar').getBoundingClientRect(); return r.top >= 0 && r.bottom <= (bar.height ? bar.top : innerHeight) && document.activeElement === n; })()"), `${tag}: the sentence is in view and focused`);
  check(digits(await c.ev(`document.querySelector("${SEND}").textContent`)) === raised, `${tag}: the button names the total it confirms`);
  const shown = await reads(SUBTOTAL, again + 100);
  check(shown === again + 100, `${tag}: the summary follows (${shown})`);
  if (process.env.SHOT) await c.shot(`${process.env.SHOT}-${w}.png`);
  await c.click(SEND);
  await c.wait("/^\\/fr\\/commande\\/INT-/.test(location.pathname)", 15000);
  ref = (await c.url()).split("/").pop();
  const stored = await orders();
  check(stored.length === 1 && stored[0].ref === ref && stored[0].subtotal_c / 100 === shown && stored[0].total_c / 100 === raised, `${tag}: one order, stored at the total confirmed (${stored.map((o) => o.total_c / 100)}, wanted ${raised})`);
} finally {
  if (changed) {
    const back = await setPrices(was).catch((e) => { console.log(`  ${e.message}`); return false; });
    if (!back) ok(await svc.from("products").update({ data: original }).eq("id", row.id).select("id"));
    check(back, `${tag}: the prices are put back (${was.join(", ")})`);
  }
  // this run's own order, by its reference
  if (/^INT-/.test(ref ?? "")) ok(await svc.from("shop_orders").delete().eq("ref", ref).select("ref"));
  c.close();
  admin.close();
}
process.exit(done() ? 1 : 0);

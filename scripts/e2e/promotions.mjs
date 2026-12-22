// Promotions on the site (CON-81, ADR 0006): with a promotion on, every place that shows a price
// shows the list price struck through, the new price and a badge, screen readers hear "was X, now Y",
// a banner runs above the header, and the order stores what the page showed. With it off (ended),
// everything is back to list prices and the banner is gone, on cached pages too.
//
// Two promotions, written to the LOCAL database by `seed` BEFORE `npm run build`, so the built
// (cached) pages carry them, as they would in production:
//   RUNNING  −15 % on the Moucharabieh claustra, until 2040
//   ENDING   −20 % on wallpaper, until 8 January 2031 (it ends first, so the banner speaks of it)
// The browser's clock is then moved with a script that runs before the page's own, so the same
// cached page is checked after one promotion ended and after both ended, without a rebuild.
// A promotion that starts later is not in the page at all (visitors only read running ones, so
// planned sales stay private); a start shows once the page is refreshed (CON-80).
//
// usage:
//   node scripts/e2e/promotions.mjs seed                          (before the build)
//   node scripts/e2e/promotions.mjs http://localhost:3113 1440 900
//   node scripts/e2e/promotions.mjs off                           (switches both off again)
import { supabaseStatus } from "../db/local-status.mjs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";

const RUNNING = "0e2e0000-0000-4000-8000-000000000081";
const ENDING = "0e2e0000-0000-4000-8000-000000000082";
const PIECE = "claustra-moucharabieh";
const MIRROR = "miroir-organique-laiton";
const PAPER = "papier-peint-arches";
const BETWEEN = Date.parse("2035-06-01T12:00:00Z");
const AFTER = Date.parse("2040-06-01T12:00:00Z");

// the local database only: this script writes rows
const db = async () => {
  const st = await supabaseStatus();
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("promotions e2e runs against the local database only");
  return createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
};

const [arg, W = "1440", H = "900"] = process.argv.slice(2);

if (arg === "seed" || arg === "off") {
  const rows = [
    { id: RUNNING, name: "Test e2e claustra", scope: "products", categories: [], products: [PIECE], kind: "percent", value: 15, starts_at: "2026-01-01T00:00:00Z", ends_at: "2040-01-01T00:00:00Z" },
    { id: ENDING, name: "Test e2e papier peint", scope: "categories", categories: ["papier-peint"], products: [], kind: "percent", value: 20, starts_at: "2026-01-01T00:00:00Z", ends_at: "2031-01-08T23:00:00Z" },
  ].map((r) => ({ ...r, active: arg === "seed" }));
  const sb = await db();
  // the checks expect only these two: other test promotions left in the local database are switched off
  if (arg === "seed") {
    const { error } = await sb.from("promotions").update({ active: false }).eq("active", true).not("id", "in", `(${RUNNING},${ENDING})`);
    if (error) throw new Error(`promotions: ${error.message}`);
  }
  const { error } = await sb.from("promotions").upsert(rows);
  if (error) throw new Error(`promotions: ${error.message}`);
  console.log(arg === "seed" ? "two test promotions on (rebuild the site now)" : "test promotions off");
  process.exit(0);
}

const base = arg;
const w = Number(W), h = Number(H);
const { check, done } = checker();
const tag = `${w}px`;
const b = await open(w, h);

// a clock the page believes; null = the real one
let clockId;
async function clock(ms) {
  if (clockId) await b.uninit(clockId);
  clockId = ms === null ? undefined : await b.init(`(() => {
    const D = Date, off = ${ms} - D.now();
    class F extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }
    globalThis.Date = F;
  })()`);
}
const sr = (sel) => b.ev(`document.querySelector(${JSON.stringify(`${sel} .sr-only`)})?.textContent ?? null`);
const deal = (sel) => b.ev(`!!document.querySelector(${JSON.stringify(`${sel}.price--deal, ${sel} .price--deal`)})`);
const banner = () => b.ev("document.querySelector('.promo-banner')?.dataset.promo ?? null");
const num = (s) => Number((s ?? "").replace(/[^\d]/g, ""));

// ---- the real clock: both promotions run, rendered by the server
await clock(null);
await b.go(`${base}/fr/produit/${MIRROR}`);
await b.ev("localStorage.removeItem('interya-cart-v1')");
check(!(await deal(".buy-price-wrap")), `${tag}: a piece without a promotion is at list price (${await sr(".buy-price-wrap")})`);
check(await banner() === ENDING, `${tag}: the banner speaks of the promotion that ends first`);
check(/−20 % sur le papier peint, jusqu’au 8 janvier/.test(await b.ev("document.querySelector('.promo-banner')?.textContent ?? ''")), `${tag}: the banner says what, on what, until when, in French`);

await b.go(`${base}/fr/produit/${PIECE}`);
const pdp = await sr(".buy-price-wrap");
check(await deal(".buy-price-wrap") && /^avant [\d\s]+\sDH, maintenant [\d\s]+\sDH$/.test(pdp), `${tag}: product page: struck price, new price, said as "avant X, maintenant Y" (${pdp})`);
const was = Number(await b.ev("document.querySelector('.buy-price-wrap .price--deal').dataset.was"));
const now = num(pdp.split("maintenant")[1]);
check(now === was - Math.round(was * 0.15), `${tag}: the new price is 15 % off, to the dirham (${was} → ${now})`);
check(/−15 %/.test(await b.ev("document.querySelector('.buy-price-wrap .price-badge')?.textContent ?? ''")), `${tag}: the badge reads −15 %`);
// what search engines read: the Offer of the size the page opens on is the price shown, with the end day (CON-284)
const offer = await b.ev(`(() => {
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).find((x) => x["@type"] === "Product");
  return ld?.offers?.[0] ?? null;
})()`);
check(offer?.price === now && offer?.priceValidUntil === "2040-01-01", `${tag}: the product's Offer says the price shown, until the promotion ends (${JSON.stringify(offer && { price: offer.price, until: offer.priceValidUntil })})`);
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/promo-product-${w}.png`);

// the 3D studio the product page opens keeps the catalogue price, so the promotion too
const link = await b.ev("[...document.querySelectorAll('.buybox a')].find((a) => /configurateur\\?/.test(a.href))?.getAttribute('href') ?? ''");
if (link) {
  await b.go(base + link);
  await b.wait("!!document.querySelector('.studio-amount-wrap .sr-only')", 10000);
  check(await sr(".studio-amount-wrap") === pdp, `${tag}: the 3D studio shows the same struck and new price (${await sr(".studio-amount-wrap")})`);
} else console.log(`SKIP ${tag}: ${PIECE} has no 3D link`);

await b.go(`${base}/fr/catalogue`);
check(await deal(`.pcard[href$="/produit/${PIECE}"]`), `${tag}: the catalogue card shows the promotion`);
check(await deal(`.pcard[href$="/produit/${PAPER}"]`), `${tag}: a wallpaper card shows the family promotion`);
check(!(await deal(`.pcard[href$="/produit/${MIRROR}"]`)), `${tag}: a card without a promotion shows its list price only`);

await b.go(`${base}/en/produit/${PIECE}`);
check(/^was [\d,]+\sDH, now [\d,]+\sDH$/.test(await sr(".buy-price-wrap")), `${tag}: English readers hear "was X, now Y"`);
check(/20% off wallpaper, until 8 January/.test(await b.ev("document.querySelector('.promo-banner')?.textContent ?? ''")), `${tag}: the banner speaks English`);

// the cart, the checkout, the order the server stores, and the WhatsApp message
await b.go(`${base}/fr/produit/${PIECE}`);
// a long one-word title once made the page wider than a phone, and the tap missed the button (CON-95)
check(await b.ev("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), `${tag}: the product page does not scroll sideways`);
await b.click(".buy-add");
await sleep(300);
await b.go(`${base}/fr/panier`);
check(await sr(".line-price") === pdp, `${tag}: cart line = product page (${await sr(".line-price")})`);
await b.go(`${base}/fr/commande`);
check(await sr(".checkout-sum .line-price") === pdp, `${tag}: checkout line = product page`);
await b.fill("input[name=name]", "Test Promo");
await b.fill("input[name=phone]", "0612345678");
await b.fill("input[name=address]", "Rue des tests");
await b.click("input[name=payment][value=transfer]");
await b.click(".checkout-sum .btn");
await sleep(3000);
const ref = (await b.url()).split("/").pop();
check(/^INT-[2-9A-HJ-NP-Z]{10}$/.test(ref), `${tag}: the order went through (${ref})`);
{
  const { data } = await (await db()).from("shop_orders").select("lines").eq("ref", ref).maybeSingle();
  const l = data?.lines?.[0];
  check(l?.unit === now && l?.was === was && l?.promo?.id === RUNNING, `${tag}: the server stored the new price, the list price and the promotion (${l?.unit} / ${l?.was})`);
}
const wa = await b.ev("decodeURIComponent(document.querySelector('.done-wa a')?.href ?? '')");
check(/au lieu de [\d\s]+\sDH, promotion « Test e2e claustra »/.test(wa), `${tag}: the WhatsApp message names the old price and the promotion`);

// ---- the same cached pages once the wallpaper promotion ended: it goes, the other stays
await clock(BETWEEN);
await b.go(`${base}/fr/produit/${PAPER}`);
await b.wait("document.querySelector('.promo-banner')?.dataset.promo !== " + JSON.stringify(ENDING));
check(!(await deal(".buy-price-wrap")), `${tag}: wallpaper is back at list price when its promotion ends (cached page)`);
check(await banner() === RUNNING, `${tag}: the banner moves on to the promotion still running`);
await b.go(`${base}/fr/produit/${PIECE}`);
check(await sr(".buy-price-wrap") === pdp, `${tag}: the claustra keeps its promotion`);

// ---- after both ended: list prices everywhere, no banner, and the struck price was the list price
await clock(AFTER);
for (const path of [`/fr/produit/${PAPER}`, "/fr/catalogue", "/en/catalogue", `/fr/produit/${PIECE}`]) {
  await b.go(base + path);
  await sleep(300);
  check(await banner() === null && !(await b.ev("!!document.querySelector('.price--deal')")), `${tag}: ${path}: no banner and list prices once the promotions ended`);
}
check(num(await sr(".buy-price-wrap")) === was, `${tag}: the struck price was the real list price (${was})`);
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/promo-after-${w}.png`);

check(!b.errors?.length, `${tag}: no errors in the page${b.errors?.length ? ` (${b.errors[0]})` : ""}`);
b.close();
process.exit(done() ? 1 : 0);

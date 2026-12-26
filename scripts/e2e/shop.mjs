// The buying path, end to end: catalogue → product → order → confirmation,
// plus every new shop page loading without errors and without sideways scroll.
// usage: node scripts/e2e/shop.mjs http://localhost:3112 1440 900 [screenshot-dir]
import { supabaseStatus } from "../db/local-status.mjs";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { join } from "node:path";
import { open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900", shots] = process.argv.slice(2);
const b = await open(+w, +h);
// the clicks below need the element where it lands at once
const go = b.go;
b.go = async (url) => { await go(url); await b.ev("document.documentElement.style.scrollBehavior='auto'"); };
let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.error(`✗ ${msg}`); } else console.log(`✓ ${msg}`); };
const snap = async (name) => {
  if (!shots) return;
  const r = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 70 });
  writeFileSync(join(shots, `${w}-${name}.jpg`), Buffer.from(r.data, "base64"));
};

for (const path of ["/fr", "/fr/catalogue", "/fr/catalogue/neons", "/en/catalogue?budget=0-1000", "/fr/creer", "/fr/photo", "/fr/conseil", "/fr/panier"]) {
  await b.go(base + path);
  const wide = await b.ev("document.documentElement.scrollWidth > window.innerWidth + 1");
  ok(!wide, `${path}: no sideways scroll`);
  const h1 = await b.ev("document.querySelector('h1')?.textContent?.trim() ?? ''");
  ok(h1.length > 0, `${path}: has a heading (${h1.slice(0, 40)})`);
  await snap(path.replace(/[/?=]/g, "_") || "home");
}

// on a phone the catalogue filters fold behind one button and open as a sheet that stays open while picking
await b.go(`${base}/fr/catalogue`);
const visible = (s) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(s)}); const r = e?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0; })()`);
if (+w <= 600) {
  ok(await visible(".fsheet-open") && !(await visible(".cat-filters .chip")), "phone: the filters are behind one button");
  await b.click(".fsheet-open");
  await sleep(500);
  ok(await b.ev("document.querySelector('.fsheet').open"), "phone: the button opens the filter sheet");
  await b.click(".fsheet .chip");
  await sleep(2500);
  ok(/room=/.test(await b.url()) && await b.ev("document.querySelector('.fsheet').open"), "phone: a filter applies and the sheet stays open");
  ok(/ · 1$/.test(await b.ev("document.querySelector('.fsheet-open').textContent")), "phone: the button counts the filters on");
  await b.click(".fsheet-foot .btn");
  await sleep(400);
  ok(!(await b.ev("document.querySelector('.fsheet').open")), "phone: the sheet closes on its button");
  await snap("catalogue-filtered");
} else {
  ok(!(await visible(".fsheet-open")) && await visible(".cat-pick") && !(await visible(".cat-choices .chip")), "the filters sit in the page, their choices put away");
  await b.click(".cat-pick");
  await sleep(300);
  ok(await visible(".cat-choices .chip"), "a filter opens on its choices");
}

// a catalogue piece, a size, the order
await b.go(`${base}/fr/produit/miroir-organique-laiton`);
await snap("product");
const price0 = await b.ev("document.querySelector('.buy-price-wrap .sr-only').textContent");
await b.click(".opt-row .opt-btn:nth-child(2) input");
await sleep(500);
const price1 = await b.ev("document.querySelector('.buy-price-wrap .sr-only').textContent");
ok(price0 !== price1, `size changes the price (${price0} → ${price1})`);
await b.click(".buy-add");
ok((await b.ev("document.querySelector('.cart-n').textContent")) === "1", "the header counts one piece");
await b.click(".buy-now");
await sleep(1500);
ok((await b.url()) === "/fr/commande", "Order now goes to checkout");
await snap("checkout");
ok(await b.ev("!!document.querySelector('input[name=payment][value=cod]:disabled')"), "cash on delivery is off for a made-to-order piece");
ok(await b.ev("/Acompte/.test(document.querySelector('.checkout-sum').textContent)"), "the deposit is shown");

await b.fill("input[name=name]", "Test Client");
await b.fill("input[name=phone]", "0612345678");
await b.fill("input[name=address]", "Rue des tests");
await b.click("input[name=payment][value=transfer]");
await b.click(".checkout-sum .btn");
await sleep(3000);
const at = await b.url();
// new references have 10 characters from the crypto generator (CON-213)
ok(/^\/fr\/commande\/INT-[2-9A-HJ-NP-Z]{10}$/.test(at), `confirmation page (${at})`);
// What the server stored is what counts: the order's subtotal must be the price the page showed.
// Reads the local Supabase only; without one (no database), the check is skipped and says so.
{
  const stored = await storedSubtotal(at.split("/").pop());
  if (stored === undefined) console.log("SKIP the stored price check: no local Supabase");
  else ok(stored === digits(price1), `the server stores the price shown (${stored} / ${digits(price1)})`);
}
ok(await b.ev("/RIB/.test(document.body.textContent)"), "bank details are shown for a transfer");
ok(await b.ev("!!document.querySelector('.done-wa a[href^=\"https://wa.me/\"]')"), "WhatsApp confirmation is offered");
ok((await b.ev("document.querySelector('.cart-n').textContent")) === "0", "the order is emptied");
await snap("done");

// a neon product page: the same colour picker as the studio; any colour costs the plain price,
// the colour-changing tube its supplement, and "see it in 3D" carries the colour
await b.go(`${base}/fr/produit/neon-salam`);
ok(await b.ev("!!document.querySelector('.buybox [data-neon-picker]')"), "a neon product page has the colour picker");
const plain = await b.ev("document.querySelector('.buy-price-wrap .sr-only').textContent");
await b.ev("document.querySelector('.buybox .np-more').open = true");
await b.click(".buybox .np-hex-field input");
await b.ev("document.querySelector('.buybox .np-hex-field input').select()");
await b.send("Input.insertText", { text: "12abef" });
for (const type of ["rawKeyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
await sleep(600);
ok(await b.ev("document.querySelector('.buybox [data-neon-label]').textContent") === "#12ABEF", "a typed colour is the chosen colour");
ok(await b.ev("document.querySelector('.buybox .np-tube').dataset.nearest") === "blue", "its nearest real tube is named");
ok((await b.ev("document.querySelector('.buy-price-wrap .sr-only').textContent")) === plain, `any colour costs the plain price (${plain})`);
ok(await b.ev("[...document.querySelectorAll('.buybox a')].some((a) => /configurateur\\?.*color=12abef/.test(a.href))"), "the 3D link carries the colour");
await b.click(".buybox .np-presets .np-swatch:last-child input");
await sleep(600);
ok((await b.ev("document.querySelector('.buy-price-wrap .sr-only').textContent")) !== plain, "the colour-changing tube costs more");
await snap("product-neon");

// a neon in the studio, priced and added
await b.go(`${base}/fr/configurateur?type=neon&text=salam&w=90`);
await sleep(2500);
await snap("studio-neon");
const est = await b.ev("document.querySelector('.studio-amount-wrap .sr-only')?.textContent ?? ''");
ok(/DH/.test(est), `the studio shows an estimate (${est})`);
// on a phone the 3D view stays pinned over the middle of the screen: press the button directly
await b.ev("document.querySelector('.studio-actions .btn').click()");
await sleep(400);
ok((await b.ev("document.querySelector('.cart-n').textContent")) === "1", "the neon is in the order");

const errs = b.errors.filter((e) => !/WebGL|THREE\.|GPU|favicon|404 \(Not Found\)|Failed to load resource/.test(e));
ok(errs.length === 0, `no script errors${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);

function digits(text) {
  return Number(String(text).replace(/[^0-9]/g, ""));
}

/** The subtotal the server saved for an order, from the local Supabase. undefined when there is none. */
async function storedSubtotal(ref) {
  let st;
  try {
    st = await supabaseStatus();
  } catch {
    return undefined;
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) return undefined;
  const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.from("shop_orders").select("subtotal_c").eq("ref", ref).single();
  if (error) throw new Error(`order ${ref}: ${error.message}`);
  // stored in centimes since CON-210; the page shows whole dirhams
  return data.subtotal_c / 100;
}

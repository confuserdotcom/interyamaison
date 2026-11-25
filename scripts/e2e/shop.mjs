// The buying path, end to end: catalogue → product → order → confirmation,
// plus every new shop page loading without errors and without sideways scroll.
// usage: node scripts/e2e/shop.mjs http://localhost:3112 1440 900 [screenshot-dir]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900", shots] = process.argv.slice(2);
const b = await open(+w, +h);
// the site scrolls smoothly; the clicks below need the element where it lands at once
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

// a catalogue piece, a size, the order
await b.go(`${base}/fr/produit/miroir-organique-laiton`);
await snap("product");
const price0 = await b.ev("document.querySelector('.buy-price').textContent");
await b.click(".opt-row .opt-btn:nth-child(2) input");
await sleep(500);
const price1 = await b.ev("document.querySelector('.buy-price').textContent");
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
ok(/^\/fr\/commande\/INT-[2-9A-Z]{6}$/.test(at), `confirmation page (${at})`);
ok(await b.ev("/RIB/.test(document.body.textContent)"), "bank details are shown for a transfer");
ok(await b.ev("!!document.querySelector('.done-wa a[href^=\"https://wa.me/\"]')"), "WhatsApp confirmation is offered");
ok((await b.ev("document.querySelector('.cart-n').textContent")) === "0", "the order is emptied");
await snap("done");

// a neon in the studio, priced and added
await b.go(`${base}/fr/configurateur?type=neon&text=salam&w=90`);
await sleep(2500);
await snap("studio-neon");
const est = await b.ev("document.querySelector('.studio-amount')?.textContent ?? ''");
ok(/DH/.test(est), `the studio shows an estimate (${est})`);
// on a phone the 3D view stays pinned over the middle of the screen: press the button directly
await b.ev("document.querySelector('.studio-actions .btn').click()");
await sleep(400);
ok((await b.ev("document.querySelector('.cart-n').textContent")) === "1", "the neon is in the order");

const errs = b.errors.filter((e) => !/WebGL|THREE\.|GPU|favicon|404 \(Not Found\)|Failed to load resource/.test(e));
ok(errs.length === 0, `no script errors${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);

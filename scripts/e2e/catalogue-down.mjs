// The cart and the checkout when the catalogue cannot be read (CON-279): the lines stay, with no
// price and nothing marked "no longer available"; a passing-problem note with "try again" and
// WhatsApp; no order form. The server must be built and run with a database that does not answer:
//
//   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_ANON_KEY=x npm run build
//   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_ANON_KEY=x npx next start -p 3112
//
// usage: node scripts/e2e/catalogue-down.mjs http://localhost:3112 390 844 [fr|en] [screenshot-dir]
import { join } from "node:path";
import { checker, open } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900", lang = "fr", shots] = process.argv.slice(2);
const tag = `${w} ${lang}`;
const b = await open(+w, +h);
const { check, done } = checker();

// a piece the real catalogue sells and the stand-in test catalogue does not
const line = {
  id: "down-1", kind: "product", slug: "only-in-the-real-catalogue", variant: "60x90", title: "Miroir réel", detail: "60 × 90 cm",
  qty: 1, unit: 1290, estimate: false, madeToOrder: false, fragile: false,
};
await b.go(`${base}/${lang}`);
await b.ev(`localStorage.clear(); localStorage.setItem("interya-cart-v1", ${JSON.stringify(JSON.stringify([line]))}); true`);

for (const path of ["panier", "commande"]) {
  await b.go(`${base}/${lang}/${path}`);
  const ready = await b.wait("!!document.querySelector('.lines .line')", 10000);
  check(ready, `${tag} /${path}: the line is still in the order`);
  check((await b.ev("document.querySelectorAll('[data-gone], .line-gone, .line-drop').length")) === 0, `${tag} /${path}: nothing marked no longer available`);
  check((await b.ev("document.querySelectorAll('.line-price').length")) === 0, `${tag} /${path}: no price shown for a line nobody could check`);
  const note = await b.ev("document.querySelector('.cart-sum .form-error[role=status]')?.textContent ?? ''");
  check(/WhatsApp/.test(note), `${tag} /${path}: the note says to try again or write on WhatsApp (${note.slice(0, 50)}…)`);
  check(await b.ev("!!document.querySelector('.cart-sum .form-error a[href*=\"wa.me\"], .cart-sum .form-error a[href*=\"whatsapp\"]')"), `${tag} /${path}: WhatsApp is a link`);
  check(await b.ev("[...document.querySelectorAll('.cart-sum button')].some((e) => e.getBoundingClientRect().height >= 44)"), `${tag} /${path}: "try again" is a button of 44 px or more`);
  check(!(await b.ev("!!document.querySelector('.checkout input[name=name]')")), `${tag} /${path}: no order form to fill in vain`);
  check(!(await b.ev("document.documentElement.scrollWidth > window.innerWidth + 1")), `${tag} /${path}: no sideways scroll`);
  if (shots) await b.shot(join(shots, `catalogue-down-${path}-${w}-${lang}.png`), { full: true });
}

process.exit(done() ? 1 : 0);

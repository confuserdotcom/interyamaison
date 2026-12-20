// The client's order page asks for what is due now, never the deposit a second time (CON-221),
// and holds nothing a stranger could use: no e-mail, no phone, until the client presses Pay (CON-213).
// Against a local build and the local database:
//   node scripts/e2e/order-due.mjs http://localhost:3112 1440 900
// Three card orders are written straight into the local database (as checkout writes them, with
// `paid_c` as the CMI callback leaves it): nothing paid, the deposit paid, everything paid. One has
// an old 6-character reference, which must still open.
// When the server has CMI keys (CI sets test ones), Pay is pressed and the signed form it gets
// back is checked; the post to CMI is stopped in the page, so nothing leaves the machine.
// At 1440 px, the per-connection limit on order pages is checked too, from a made-up address.
import { supabaseStatus } from "../db/local-status.mjs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const { check, done } = checker();
const tag = `${w}px`;

// the local database only: this script writes rows
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("order-due e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newRef = (n) => `INT-${Array.from({ length: n }, () => ABC[Math.floor(Math.random() * 32)]).join("")}`;
const order = async (paid, n) => {
  const ref = newRef(n);
  const local = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const phone = `06 ${local.replace(/(\d{2})(?=\d)/g, "$1 ")}`.trim();
  const email = `due-${local}@example.test`;
  const { error } = await db.from("shop_orders").insert({
    ref, payment_method: "card", customer_name: `Due ${w}`, phone, email,
    city: "Oujda", address: "12 rue de l'atelier", zone: "oujda", lang: "fr",
    lines: [{ id: "l1", kind: "custom", title: "Miroir sur mesure", detail: "80 × 120 cm", qty: 1, unit: 4950, estimate: false, madeToOrder: true, fragile: true }],
    subtotal_c: 495000, delivery_c: 5000, total_c: 500000, deposit_c: 150000, paid_c: paid * 100,
  });
  if (error) throw new Error(`web order: ${error.message}`);
  return { ref, phone, email, local };
};

const box = (attr) => `document.querySelector('.pay-box')?.dataset.${attr}`;
// the post to CMI is held in the page: the fields are kept for the check instead
const holdPost = `HTMLFormElement.prototype.submit = function () { window.__cmi = Object.fromEntries(new FormData(this)); }; true`;

const b = await open(w, h);
const cases = [
  { paid: 0, n: 10, due: "1500", stage: "deposit", cmi: "1500.00", what: "nothing paid: the deposit" },
  { paid: 1500, n: 6, due: "3500", stage: "balance", cmi: "3500.00", what: "old reference, deposit paid: what is left, not the deposit again" },
  { paid: 5000, n: 10, due: "0", stage: "paid", cmi: null, what: "all paid: nothing to pay" },
];
let cardKeys = false;
for (const c of cases) {
  const o = await order(c.paid, c.n);
  for (const lang of ["fr", "en"]) {
    await b.go(`${base}/${lang}/commande/${o.ref}`);
    check(await b.wait(`!!document.querySelector('.pay-box')`, 10000), `${tag} ${lang} ${c.what}: the page has drawn`);
    check((await b.ev(box("due"))) === c.due && (await b.ev(box("dueStage"))) === c.stage, `${tag} ${lang} ${c.what} (${await b.ev(box("due"))}, ${await b.ev(box("dueStage"))})`);
    // the page carries no e-mail and no phone (CON-213); the drawn page holds the server's
    // payload too (the inline script tags), so this also covers what was sent
    const page = await b.ev("document.documentElement.outerHTML");
    check(!page.includes(o.email) && !page.includes(o.local) && !page.includes(o.phone), `${tag} ${lang} ${c.what}: no e-mail or phone in the page`);
    const button = await b.ev(`!!document.querySelector('[data-card-pay="idle"] button')`);
    if (button) cardKeys = true;
    if (c.cmi === null) {
      check(!button, `${tag} ${lang}: no Pay button once paid`);
    } else if (button) {
      await b.ev(holdPost);
      await b.click(`[data-card-pay="idle"] button`);
      check(await b.wait(`!!window.__cmi`, 10000), `${tag} ${lang} ${c.what}: Pay builds the CMI form`);
      const f = await b.ev("window.__cmi ?? {}");
      check(f.amount === c.cmi && f.oid === o.ref, `${tag} ${lang} ${c.what}: CMI is asked for ${c.cmi} on ${o.ref} (${f.amount}, ${f.oid})`);
      check(f.email === o.email && f.tel === o.phone, `${tag} ${lang} ${c.what}: the e-mail and phone go to CMI only, after Pay`);
      check(f.lang === lang && /^[A-Za-z0-9+/=]+$/.test(f.HASH ?? ""), `${tag} ${lang} ${c.what}: the form is in ${lang} and signed`);
      // only CMI's fields: anything else posted (React's $ACTION_* inputs, say) breaks the signature
      check(Object.keys(f).every((k) => /^[A-Za-z]+$/.test(k)), `${tag} ${lang} ${c.what}: CMI gets only its own fields (${Object.keys(f).filter((k) => !/^[A-Za-z]+$/.test(k)).join(",")})`);
    }
    if (c.stage === "paid") {
      const said = lang === "fr" ? "Cette commande est payée" : "This order is paid";
      check(await b.ev(`document.querySelector('.pay-box [role=status]')?.textContent.includes(${JSON.stringify(said)})`), `${tag} ${lang}: the page says the order is paid`);
      check(!(await b.ev(`!!document.querySelector('.pay-box form, .pay-box .btn')`)), `${tag} ${lang}: no pay button once paid`);
    }
    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${lang} ${c.what}: no sideways scroll`);
  }
}
if (!cardKeys) console.log(`  (${tag}: no CMI keys on this server, Pay not pressed)`);
b.close();

// One connection may open 60 order pages an hour (CON-213). A made-up address from the
// documentation range, so the browser checks above and other runs keep their own count.
if (w >= 1000) {
  const ip = `203.0.113.${1 + Math.floor(Math.random() * 250)}`;
  const { ref } = await order(0, 10);
  const get = () => fetch(`${base}/fr/commande/${ref}`, { headers: { "x-forwarded-for": ip } }).then((r) => r.text());
  let opened = 0;
  // the markup, not the text: the page's CSS is inlined (CON-352), so a class name alone is in every page
  const limited = (html) => /<[^>]+\sdata-rate-limited\b/.test(html);
  const payBox = (html) => /class="[^"]*\bpay-box\b/.test(html);
  for (let i = 0; i < 60; i++) if (!limited(await get())) opened++;
  check(opened === 60, `the first 60 order pages of one connection open (${opened})`);
  const last = await get();
  check(limited(last) && !payBox(last), "the 61st is refused, without the order");
}
process.exit(done() ? 1 : 0);

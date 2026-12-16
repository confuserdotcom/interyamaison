// The client's order page asks for what is due now, never the deposit a second time (CON-221).
// Against a local build and the local database:
//   node scripts/e2e/order-due.mjs http://localhost:3112 1440 900
// Three card orders are written straight into the local database (as checkout writes them, with
// `paid` as the CMI callback leaves it): nothing paid, the deposit paid, everything paid.
// When the server has CMI keys (a test gateway is enough), the hidden CMI amount is checked too.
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

const newRef = () => `INT-${Array.from({ length: 6 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 32)]).join("")}`;
const order = async (paid) => {
  const ref = newRef();
  const local = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const { error } = await db.from("shop_orders").insert({
    ref, payment_method: "card", customer_name: `Due ${w}`, phone: `06 ${local.replace(/(\d{2})(?=\d)/g, "$1 ")}`.trim(), email: null,
    city: "Oujda", address: "12 rue de l'atelier", zone: "oujda", lang: "fr",
    lines: [{ id: "l1", kind: "custom", title: "Miroir sur mesure", detail: "80 × 120 cm", qty: 1, unit: 4950, estimate: false, madeToOrder: true, fragile: true }],
    subtotal: 4950, delivery: 50, total: 5000, deposit: 1500, paid,
  });
  if (error) throw new Error(`web order: ${error.message}`);
  return ref;
};

const box = (attr) => `document.querySelector('.pay-box')?.dataset.${attr}`;
const cmiAmount = `document.querySelector('.pay-box form input[name="amount"]')?.value ?? null`;

const b = await open(w, h);
const cases = [
  { paid: 0, due: "1500", stage: "deposit", cmi: "1500.00", what: "nothing paid: the deposit" },
  { paid: 1500, due: "3500", stage: "balance", cmi: "3500.00", what: "deposit paid: what is left, not the deposit again" },
  { paid: 5000, due: "0", stage: "paid", cmi: null, what: "all paid: nothing to pay" },
];
for (const c of cases) {
  const ref = await order(c.paid);
  for (const lang of ["fr", "en"]) {
    await b.go(`${base}/${lang}/commande/${ref}`);
    check(await b.wait(`!!document.querySelector('.pay-box')`, 10000), `${tag} ${lang} ${c.what}: the page has drawn`);
    check((await b.ev(box("due"))) === c.due && (await b.ev(box("dueStage"))) === c.stage, `${tag} ${lang} ${c.what} (${await b.ev(box("due"))}, ${await b.ev(box("dueStage"))})`);
    const amount = await b.ev(cmiAmount);
    // no CMI keys on this server: the card form is not drawn at all, which is checked for "paid" only
    if (amount !== null || c.cmi === null) check(amount === c.cmi, `${tag} ${lang} ${c.what}: CMI is asked for ${c.cmi ?? "nothing"} (${amount})`);
    if (c.stage === "paid") {
      const said = lang === "fr" ? "Cette commande est payée" : "This order is paid";
      check(await b.ev(`document.querySelector('.pay-box [role=status]')?.textContent.includes(${JSON.stringify(said)})`), `${tag} ${lang}: the page says the order is paid`);
      check(!(await b.ev(`!!document.querySelector('.pay-box form, .pay-box .btn')`)), `${tag} ${lang}: no pay button once paid`);
    }
    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${lang} ${c.what}: no sideways scroll`);
  }
}
b.close();
process.exit(done() ? 1 : 0);

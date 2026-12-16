// Coming back from CMI's card page (CON-225). "Payment received" is said only once CMI's signed
// call has been recorded, never because the browser came back to the ok address.
// Against a local build with test CMI values (never real keys) and the local database:
//   CMI_CLIENT_ID=600000000 CMI_STORE_KEY=ci-test-store-key CMI_GATEWAY_URL=https://testpayment.cmi.co.ma/fim/est3Dgate npx next build && npx next start -p 3112
//   CMI_STORE_KEY=ci-test-store-key node scripts/e2e/order-paid.mjs http://localhost:3112 1440 900
// CMI itself is never called: Pay's post is held in the page, and CMI's browser return and signed
// server call are made here, the way CMI would make them.
// Per language: the failure return (calm, the order kept, Pay again); the ok address typed with
// nothing paid (confirming, no Pay button); CMI's signed call arriving while the page waits
// (received, with the amount). At 1440 px in French, the late confirmation (about 30 s).
import { supabaseStatus } from "../db/local-status.mjs";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const STORE_KEY = process.env.CMI_STORE_KEY ?? "ci-test-store-key";
const { check, done } = checker();

// the local database only: this script writes rows
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("order-paid e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newRef = () => `INT-${Array.from({ length: 10 }, () => ABC[Math.floor(Math.random() * 32)]).join("")}`;
// a 5 000 DH made-to-measure card order with a 1 500 DH deposit, nothing paid, as checkout writes it
const order = async () => {
  const ref = newRef();
  const local = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const { error } = await db.from("shop_orders").insert({
    ref, payment_method: "card", customer_name: `Paid ${w}`, phone: `06${local}`, email: `paid-${local}@example.test`,
    city: "Oujda", address: "12 rue de l'atelier", zone: "oujda", lang: "fr",
    lines: [{ id: "l1", kind: "custom", title: "Miroir sur mesure", detail: "80 × 120 cm", qty: 1, unit: 4950, estimate: false, madeToOrder: true, fragile: true }],
    subtotal_c: 495000, delivery_c: 5000, total_c: 500000, deposit_c: 150000, paid_c: 0,
  });
  if (error) throw new Error(`web order: ${error.message}`);
  return ref;
};

// CMI's signature ("ver3"), written again here so the server's is checked against it
const sign = (f) => {
  const keys = Object.keys(f).filter((k) => !["hash", "encoding"].includes(k.toLowerCase())).sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }));
  const esc = (v) => String(v).trim().replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
  return createHash("sha512").update([...keys.map((k) => esc(f[k])), esc(STORE_KEY)].join("|"), "utf8").digest("base64");
};
// CMI's browser return is a form POST: the route must answer it with a GET of the order page
const cmiReturns = async (url, fields) => {
  const u = new URL(url);
  const r = await fetch(`${base}${u.pathname}${u.search}`, { method: "POST", body: new URLSearchParams(fields), redirect: "manual" });
  const to = r.headers.get("location") ?? "";
  return { status: r.status, path: to ? new URL(to).pathname + new URL(to).search : "" };
};

const b = await open(w, h);
// a made-up address from the documentation range, so the order-page limit (60 an hour) is this run's own
await b.send("Network.enable");
await b.send("Network.setExtraHTTPHeaders", { headers: { "x-forwarded-for": `198.51.100.${1 + Math.floor(Math.random() * 250)}` } });
const holdPost = `HTMLFormElement.prototype.submit = function () { window.__cmi = Object.fromEntries(new FormData(this)); }; true`;
const state = () => b.ev(`document.querySelector('[data-pay-back]')?.dataset.payBack ?? null`);
const screen = async (name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll('.pay-back a, .pay-back button, .pay-box button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
  // SHOTS=<folder> keeps a picture of each state, to look at
  if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/order-paid-${w}-${name.replace(/ /g, "-")}.png`, { full: true });
};

let keys = false;
for (const lang of ["fr", "en"]) {
  const ref = await order();
  const page = `${base}/${lang}/commande/${ref}`;
  await b.go(page);
  check(await b.wait(`!!document.querySelector('.pay-box')`, 10000), `${tag} ${lang}: the order page has drawn`);
  check((await state()) === null, `${tag} ${lang}: an ordinary visit says nothing about a payment`);
  if (!(await b.ev(`!!document.querySelector('[data-card-pay="idle"] button')`))) continue;
  keys = true;

  // Pay: the form for CMI, held in the page
  await b.ev(holdPost);
  await b.click(`[data-card-pay="idle"] button`);
  check(await b.wait(`!!window.__cmi`, 10000), `${tag} ${lang}: Pay builds the CMI form`);
  const { HASH, ...unsigned } = (await b.ev("window.__cmi")) ?? {};
  check(/\/api\/cmi\/boutique\/retour\?/.test(unsigned.okUrl ?? "") && unsigned.okUrl.includes(`ref=${ref}`) && unsigned.okUrl.includes("r=ok") && unsigned.okUrl.includes("avant=0"),
    `${tag} ${lang}: CMI sends the client back through the return route, with what was paid before (${unsigned.okUrl})`);
  check(unsigned.failUrl?.includes("r=echec"), `${tag} ${lang}: and the same route on failure`);
  check(HASH === sign(unsigned), `${tag} ${lang}: the return addresses are inside CMI's signature`);

  // 1. the card is declined: CMI posts the browser to the fail address
  const fail = await cmiReturns(unsigned.failUrl, { ...unsigned, ProcReturnCode: "05", Response: "Declined" });
  check(fail.status === 303 && fail.path === `/${lang}/commande/${ref}?paye=0`, `${tag} ${lang} failed: CMI's post is turned into a GET of the order page (${fail.status} ${fail.path})`);
  await b.go(`${base}${fail.path}`);
  check(await b.wait(`document.querySelector('[data-pay-back]')?.dataset.payBack === 'failed'`, 10000), `${tag} ${lang} failed: the page says the payment did not go through`);
  check(await b.ev(`document.querySelectorAll('[data-card-pay]').length === 1 && !!document.querySelector('.pay-back [data-card-pay="idle"] button')`), `${tag} ${lang} failed: one Pay button, with the message`);
  check(await b.ev(`!!document.querySelector('.pay-back a[href^="https://wa.me/"]')`), `${tag} ${lang} failed: another way to pay, on WhatsApp`);
  await screen(`${lang} failed`);

  // 2. the ok address typed, nothing recorded: no "received", and no way to pay twice
  await b.go(`${page}?paye=1&avant=0`);
  check(await b.wait(`document.querySelector('[data-pay-back]')?.dataset.payBack === 'confirming'`, 10000), `${tag} ${lang} ok address, nothing paid: it waits for the bank (${await state()})`);
  check(!(await b.ev(`!!document.querySelector('[data-card-pay]')`)), `${tag} ${lang} confirming: no Pay button while the bank confirms`);
  check(!(await b.ev(`!!document.querySelector('[data-pay-back="received"]')`)), `${tag} ${lang} confirming: never "received" from the address alone`);
  await screen(`${lang} confirming`);

  // 3. CMI's signed call arrives while the page waits
  const paid = { ...unsigned, ProcReturnCode: "00", Response: "Approved", TransId: `E2E${Date.now()}${lang}`, AuthCode: "P00001" };
  const answer = await fetch(`${base}/api/cmi/boutique`, { method: "POST", body: new URLSearchParams({ ...paid, HASH: sign(paid) }) }).then((r) => r.text());
  check(answer === "ACTION=POSTAUTH", `${tag} ${lang}: CMI's call is recorded and the money taken (${answer})`);
  check(await b.wait(`document.querySelector('[data-pay-back]')?.dataset.payBack === 'received'`, 10000), `${tag} ${lang}: the waiting page turns to "received" on its own (${await state()})`);
  check(await b.ev(`document.querySelector('[data-pay-back="received"]').dataset.amount`) === "1500", `${tag} ${lang} received: with the 1 500 DH that came in`);
  check(await b.ev(`document.querySelector('.pay-box')?.dataset.dueStage`) === "balance", `${tag} ${lang} received: what is left is the balance, not the deposit again`);
  check(await b.ev(`!document.querySelector('[data-card-pay]') && !!document.querySelector('[data-rest-later]')`), `${tag} ${lang} received: the rest is not asked for on the same screen`);
  await sleep(800);
  await screen(`${lang} received`);

  // the same address opened again later still says so: the money is recorded
  const back = await cmiReturns(unsigned.okUrl, unsigned);
  check(back.status === 303 && back.path === `/${lang}/commande/${ref}?paye=1&avant=0`, `${tag} ${lang}: the ok return is a GET of the page (${back.path})`);
  await b.go(`${base}${back.path}`);
  check(await b.wait(`document.querySelector('[data-pay-back]')?.dataset.payBack === 'received'`, 10000), `${tag} ${lang}: reopened, still received`);
}

// 4. the bank's call is late: after about 30 s the page says so, and still offers no second payment
if (keys && w >= 1000) {
  const ref = await order();
  await b.go(`${base}/fr/commande/${ref}?paye=1&avant=0`);
  check(await b.wait(`document.querySelector('[data-pay-back]')?.dataset.payBack === 'late'`, 45000), `${tag} late: the page says the confirmation is taking longer (${await state()})`);
  check(!(await b.ev(`!!document.querySelector('[data-card-pay]')`)), `${tag} late: still no Pay button`);
  check(await b.ev(`!!document.querySelector('.pay-back a[href^="https://wa.me/"]')`), `${tag} late: a way to ask on WhatsApp`);
  await screen("fr late");
}
if (!keys) console.log(`  (${tag}: no CMI keys on this server, the return from CMI not checked)`);
check(b.errors.length === 0, `${tag}: no script errors (${b.errors.slice(0, 3).join(" | ")})`);
b.close();
process.exit(done() ? 1 : 0);

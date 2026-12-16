// A web order becomes an atelier order (CON-24, CON-25, ADR 0002), with real clicks, against a
// local build and the local database:
//   npm run db:seed-users && node scripts/e2e/bridge.mjs http://localhost:3112 1440 900
// The web order is written straight into the local database, as checkout writes it; the shop
// e2e (scripts/e2e/shop.mjs) already proves checkout. This one proves what happens next.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const tag = `${w}px`;

// the local database only: this script writes rows
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("bridge e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const ref = `INT-${Array.from({ length: 6 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 32)]).join("")}`;
const local = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const { error: insErr } = await db.from("shop_orders").insert({
  ref, payment_method: "cod", customer_name: `Bridge ${w}`, phone: `06 ${local.replace(/(\d{2})(?=\d)/g, "$1 ")}`.trim(), email: null,
  city: "Oujda", address: "12 rue de l'atelier", zone: "oujda", lang: "fr",
  lines: [
    { id: "l1", kind: "custom", title: "Néon sur mesure", detail: "« salam », 90 cm", qty: 1, unit: 1800, estimate: true, madeToOrder: true, fragile: false, config: { type: "neon", query: "type=neon&t=salam&w=90" } },
    { id: "l2", kind: "product", slug: "miroir-arche", variant: "60x90", title: "Miroir Arche", detail: "60 × 90 cm", qty: 2, unit: 1200, estimate: false, madeToOrder: false, fragile: true },
  ],
  subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000,
});
if (insErr) throw new Error(`web order: ${insErr.message}`);

const screenRules = async (b, name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  // docs/ADMIN-DESIGN.md: 44 px to tap on a phone; the desk's compact controls (the views bar, 28-36 px) are clicked
  if (w >= 768) return;
  const small = await b.ev(`[...document.querySelectorAll(":is(main, [role=main]) button, :is(main, [role=main]) a.btn")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

const signIn = async (x) => {
  await x.go(`${base}/admin/login`);
  // a second browser on a busy CI runner can take longer than fill's 5 s to show the form
  check(await x.wait(`!!document.querySelector('input[name="email"]')`, 15000), `${tag}: the sign-in form shows`);
  await x.fill('input[name="email"]', team.staff.email);
  await x.fill('input[name="password"]', team.staff.password);
  await x.click("[data-login]");
  check(await x.wait("!location.pathname.startsWith('/admin/login')", 15000), `${tag}: staff signs in`);
};

const b = await open(w, h);
await signIn(b);
// a second person has the same web order open, from before the conversion
const late = await open(w, h);
await signIn(late);
await late.go(`${base}/admin/commandes/${ref}`);

// one Orders list (CON-42, CON-133): the new web order is "À confirmer", next to atelier orders, and opens from there
const cell = (r) => `[data-orders-table] [data-order-number="${r}"]`;
const row = (r) => `[data-orders-table] tr:has([data-order-number="${r}"])`;
const shown = (r) => `!!document.querySelector('${cell(r)}')?.checkVisibility()`;
const section = (r) => `document.querySelector('${cell(r)}')?.closest('[data-view-section]')?.dataset.viewSection`;
await b.go(`${base}/admin/orders?f=stage:confirm`);
check(await b.wait(shown(ref)), `${tag} list: the web order is in "À confirmer"`);
check(await b.ev(`!!document.querySelector('[data-view-tab="confirm"][aria-current]')`), `${tag} list: "À confirmer" is the filter in force`);
check(await b.ev(`document.querySelector('${cell(ref)}').dataset.source === "site"`), `${tag} list: the row says it came from the site`);
await screenRules(b, "orders list");
// the old links still land on the same list
await b.go(`${base}/admin/orders?stage=confirm`);
check(await b.wait(`new URLSearchParams(location.search).get("f") === "stage:confirm" && !location.search.includes("stage=")`, 15000), `${tag} list: an old ?stage= link becomes the filter`);
await b.go(`${base}/admin/orders`);
check(await b.wait(shown(ref)), `${tag} list: every stage shows, grouped`);
check(await b.ev(`${section(ref)} === "confirm"`), `${tag} list: the web order sits under "À confirmer"`);
check(await b.ev(`!!document.querySelector('[data-orders-table] [data-source="atelier"]')`), `${tag} list: atelier orders are in the same list`);
// the "Site" filter replaces the old shop list (CON-82): web orders only, with how they pay and the city
await b.go(`${base}/admin/commandes?statut=new`);
check(await b.wait(`location.pathname === "/admin/orders" && new URLSearchParams(location.search).get("f") === "source:site,stage:confirm"`, 15000), `${tag} site: the old shop list opens the Orders list on the site`);
check(await b.wait(shown(ref)), `${tag} site: the web order is there`);
check(await b.ev(`!!document.querySelector('[data-view-chip="source:site"]')`), `${tag} site: "Site" is the filter in force`);
check(await b.ev(`!document.querySelector('[data-orders-table] [data-source="atelier"]')`), `${tag} site: no atelier order`);
check(await b.ev(`document.querySelector('${cell(ref)} [data-site]')?.textContent.includes("À la livraison")`), `${tag} site: the row names how it is paid (cash on delivery)`);
// the city sits in the client column, which a phone hides
if (w >= 768) check(await b.ev(`document.querySelector('${row(ref)}')?.textContent.includes("Oujda")`), `${tag} site: the row names the city`);
await screenRules(b, "orders list, site");
await b.go(`${base}/admin/orders?f=source:atelier`);
check(await b.wait(`!!document.querySelector('[data-orders-table] [data-source="atelier"]')`) && await b.ev(`!document.querySelector('[data-orders-table] [data-source="site"]')`), `${tag} atelier: atelier orders only`);
await b.go(`${base}/admin/orders?q=${ref}`);
check(await b.wait(shown(ref)), `${tag} list: the search finds the web reference`);
await b.click(`${row(ref)} a.dt-main`);
check(await b.wait(`location.pathname === "/admin/commandes/${ref}"`, 15000), `${tag} list: the row opens the web order`);

await b.go(`${base}/admin/commandes/${ref}`);
// one money ledger (CON-52): staff record the cash deposit with its method and date; it is a payments row
check(await b.wait("!!document.querySelector('[data-shop-pay]')"), `${tag} pay: the web order offers "Encaisser"`);
await b.click("[data-shop-pay]");
check(await b.wait("!!document.querySelector('[data-shop-payment-form] input[name=amount]')"), `${tag} pay: the form opens`);
check(await b.ev(`document.querySelector('[data-shop-payment-form] input[name=amount]').value.replace(/\\s/g, '') === '900'`), `${tag} pay: it starts at the deposit due`);
check(await b.ev(`![...document.querySelectorAll('[data-shop-payment-form] select[name=method] option')].some((o) => o.value === 'cmi')`), `${tag} pay: card is not typed by hand`);
await screenRules(b, "payment form");
await b.click("[data-shop-payment-form] button.btn:not(.btn-quiet)");
check(await b.wait("!!document.querySelector('[data-shop-payments] li[data-payment=deposit]')", 15000), `${tag} pay: the deposit is listed`);
const { data: shopRow } = await db.from("shop_orders").select("id, paid_c, status").eq("ref", ref).single();
const { data: pays } = await db.from("payments").select("kind, method, amount_c, order_id").eq("shop_order_id", shopRow.id);
check(shopRow.paid_c === 90000 && shopRow.status === "deposit_paid", `${tag} pay: paid and step follow the ledger`);
check(pays.length === 1 && pays[0].kind === "deposit" && pays[0].method === "cash" && pays[0].amount_c === 90000 && pays[0].order_id === null, `${tag} pay: one cash deposit row`);
check(!(await b.ev("!!document.querySelector('input[name=paid], select[name=payment_status]')")), `${tag} pay: paid total and payment status are no longer typed by hand`);
check(await b.wait("document.querySelector('select[name=status]')?.value === 'deposit_paid'"), `${tag} pay: the follow-up form shows the new step, not the old one`);
// amounts in MAD, as on an atelier order (CON-210: web orders are counted in centimes and shown by formatMAD)
check(await b.ev("((t) => /MAD/.test(t) && !/\\bDH\\b/.test(t))(document.querySelector('[data-shop-payments]').textContent)"), `${tag} pay: amounts in MAD, like an atelier order`);

check(await b.wait("!!document.querySelector('#convert-title')"), `${tag}: the web order offers the atelier order`);
check(await b.ev(`document.querySelector('[aria-labelledby=convert-title]').textContent.replace(/\\s/g, '').includes('4250')`), `${tag}: the offer states the total`);
check(await b.ev(`/estimé/i.test(document.querySelector('[aria-labelledby=convert-title]').textContent)`), `${tag}: the offer warns about the estimated price`);
check(await b.ev("document.querySelectorAll('[aria-labelledby=convert-title]').length === 1"), `${tag}: one convert offer after the payment, not a stale copy`);
check(await b.ev(`/rien à retaper/.test(document.querySelector('[aria-labelledby=convert-title]').textContent)`), `${tag}: the offer says the money moves with its payments`);
await screenRules(b, "web order");
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/bridge-before-${w}.png`, { full: true });

await b.click("[aria-labelledby=convert-title] button");
check(await b.wait("location.pathname.startsWith('/admin/orders/C-')", 15000), `${tag}: converting opens the atelier order`);
const number = (await b.url()).split("?")[0].split("/").pop();

const { data: o } = await db.from("orders").select("id, agreed_c, deposit_c, note, client_id, shop_order_id").eq("number", number).single();
const { data: items } = await db.from("order_items").select("kind, qty, unit_c").eq("order_id", o.id).order("position");
const { data: c } = await db.from("clients").select("name, phone").eq("id", o.client_id).single();
check(o.agreed_c === 425000 && o.deposit_c === 90000, `${tag}: total and deposit as charged online`);
check(items.reduce((s, i) => s + i.qty * i.unit_c, 0) === o.agreed_c && items.length === 3, `${tag}: the lines add up to the total`);
check(c.name === `Bridge ${w}` && c.phone === `+2126${local}`, `${tag}: the client is the web buyer, phone in E.164`);
check(o.note.includes(ref), `${tag}: the atelier order names the web order`);
const { data: ev } = await db.from("order_events").select("meta").eq("order_id", o.id).eq("kind", "created").single();
check(ev.meta.shop_order === ref && ev.meta.web_paid_c === 90000 && ev.meta.web_unrecorded_c === 0, `${tag}: the money taken online is kept on the event`);
const { data: linked } = await db.from("payments").select("order_id").eq("shop_order_id", o.shop_order_id);
check(linked.length === 1 && linked[0].order_id === o.id, `${tag}: the deposit row now belongs to ${number} too, not copied`);

// the second person, on the old page, converts too: same atelier order, nothing new
await late.click("[aria-labelledby=convert-title] button");
check(await late.wait(`location.pathname === "/admin/orders/${number}"`, 15000), `${tag}: converting again opens the same atelier order`);
late.close();

// back on the web order: a link, no second button, and the money taken online is flagged
await b.go(`${base}/admin/commandes/${ref}`);
check(await b.wait(`!!document.querySelector('a[href="/admin/orders/${number}"]')`), `${tag}: the web order links to ${number}`);
check(!(await b.ev("!!document.querySelector('#convert-title')")), `${tag}: no second conversion is offered`);
check(await b.ev(`/se suivent maintenant dans la commande atelier/.test(document.querySelector('[data-shop-payments]').textContent)`), `${tag}: payments now point to the atelier order`);
check(!(await b.ev("!!document.querySelector('[data-shop-pay]')")), `${tag}: no "Encaisser" on a converted web order`);
await screenRules(b, "converted");

// in the list, the converted order shows once: as the atelier order, not as the web one
await b.go(`${base}/admin/orders`);
check(await b.wait(shown(number)), `${tag} list: the atelier order ${number} is listed`);
check(!(await b.ev(`!!document.querySelector('${cell(ref)}')`)), `${tag} list: the web order is not listed a second time`);
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/bridge-after-${w}.png`, { full: true });

// the client's page follows the atelier order (CON-220): the team starts making it, the client sees so
const { error: stepErr } = await db.from("orders").update({ status: "in_production" }).eq("id", o.id);
check(!stepErr, `${tag}: the atelier order moves to production${stepErr ? ` (${stepErr.message})` : ""}`);
for (const [lang, word] of [["fr", "En fabrication"], ["en", "Being made"]]) {
  await b.go(`${base}/${lang}/commande/${ref}`);
  check(await b.wait("!!document.querySelector('[data-atelier-stage]')"), `${tag} ${lang}: the client's page shows the atelier's steps`);
  check(await b.ev("document.querySelector('[data-atelier-stage]').dataset.atelierStage") === "in_production", `${tag} ${lang}: it says the order is being made`);
  const now = await b.ev("document.querySelector('.done-progress [aria-current=step]')?.textContent?.trim()");
  check(now?.startsWith(word), `${tag} ${lang}: the current step reads "${word}" (${now})`);
  check(await b.ev("document.querySelectorAll('.done-progress .is-done').length") === 1, `${tag} ${lang}: "confirmed" is done, with its date`);
  check(!(await b.ev(`/${number}|${team.staff.email}/.test(document.querySelector('main').textContent)`)), `${tag} ${lang}: nothing from the atelier's side shows (no order number, no staff)`);
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} ${lang}: no sideways scroll`);
}
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/bridge-client-${w}.png`, { full: true });
b.close();

const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("shop_order_id", o.shop_order_id);
check(count === 1, `${tag}: exactly one atelier order`);
process.exit(done() ? 1 : 0);

// CON-174: the Invoices list as a view. What each invoice still owes comes from the payments
// ledger: unpaid, partly paid, paid, cancelled by a credit note, one payment's invoice, cash with a
// courier. Then filters, groups, sort, reload, old links (?mois=, ?type=), the accountant's month
// above the list, and what the accountant sees. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/invoices-view.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 en). SHOTS=/some/dir keeps screenshots. Nothing goes to the clients.
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { freshCode, loginAs } from "./login.mjs";

const [base, W = "1440", H = "900", LANG = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768, en = LANG === "en";
const tag = `${w}px ${LANG}`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
ok(await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
// the manager cancels an invoice: second step needed
const manager = createClient(st.API_URL, st.ANON_KEY, opts);
ok(await manager.auth.signInWithPassword({ email: team.manager.email, password: team.manager.password }));
const factor = ok(await manager.auth.mfa.listFactors()).totp[0];
ok(await manager.auth.mfa.challengeAndVerify({ factorId: factor.id, code: await freshCode(team.manager.totpSecret) }));

// legal mentions, or nothing can be invoiced; put back whatever was there at the end
const KEEP = "legal_name, legal_form, address, ice, if_number, rc, patente, vat_bp, footer";
const before = ok(await svc.from("invoice_settings").select(KEEP).eq("id", 1).single());
ok(await svc.from("invoice_settings").update({ legal_name: "Interya Maison SARL", address: "12 Bd Mohammed V, Oujda", ice: "001234567000089", if_number: "12345678", rc: "4567", patente: "45678901" }).eq("id", 1));

// ---- one invoice per case, each on an order of 2 550 MAD, for clients sharing a word only this run uses
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const word = `Fa${[...run].map((d) => "abcdefghij"[Number(d)]).join("")}`;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
async function order(name, i) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `${name} ${word}`, phone: `+2127${run}${String(i).padStart(2, "0")}`, lang: "fr" } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Arche", qty: 1, unit_c: 255000 }] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: ok(await staff.from("quotes").select("version").eq("id", q.id).single()).version }));
  return { number: on, id: ok(await staff.from("orders").select("id").eq("number", on).single()).id };
}
const pay = async (o, amount, method = "cash") => ok(await staff.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: method, p_amount: amount, p_on: today, p_note: null }));
const issue = async (o, payment = null) => ok(await staff.rpc("issue_invoice", { p_order: o.id, p_payment: payment, p_buyer: {} }));
const idOf = async (n) => ok(await staff.from("invoices").select("id").eq("number", n).single()).id;

const oUnpaid = await order("Amal", 1), unpaid = await issue(oUnpaid);
// the invoice comes first, then the money: the copy on the invoice says nothing was paid, the ledger knows better
const oPartial = await order("Badr", 2), partial = await issue(oPartial);
await pay(oPartial, 127500);
const oPaid = await order("Chama", 3), paid = await issue(oPaid);
await pay(oPaid, 255000, "transfer");
const oCancelled = await order("Driss", 4), cancelled = await issue(oCancelled);
const credit = ok(await manager.rpc("cancel_invoice", { p_invoice: await idOf(cancelled), p_reason: "e2e" }));
const oDeposit = await order("Esma", 5), deposit = await issue(oDeposit, await pay(oDeposit, 100000));
const oCourier = await order("Fouad", 6), courier = await issue(oCourier);
await pay(oCourier, 255000, "cod");
// an invoice of another month: issued invoices are frozen, so this one is written with its date
const OLD_MONTH = "2002-03";
const oOld = await order("Amal", 1), old = `F-T-${run}`;
ok(await svc.from("invoices").insert({ number: old, kind: "invoice", order_id: oOld.id, issued_on: `${OLD_MONTH}-15`, lang: "fr", seller: {}, buyer: { name: `Hôtel ${word}` }, ht_c: 212500, vat_c: 42500, ttc_c: 255000 }));

const T = en
  ? { summary: "7 invoices · 1 credit note · 6 375 MAD to collect", collect: "to collect", partly: "Partly paid", month: "March 2002", noGroup: "No grouping" }
  : { summary: "7 factures · 1 avoir · 6 375 MAD à encaisser", collect: "à encaisser", partly: "Payées en partie", month: "mars 2002", noGroup: "Aucun groupe" };

const s = await open(w, h);
await loginAs(s, base, team.manager);
const go = async (qs, b = s) => {
  await b.go(`${base}/admin/invoices?${qs}${qs ? "&" : ""}lang=${LANG}`);
  await b.wait("!!document.querySelector('[data-invoices-page]')", 20000);
};
const clean = (x) => String(x ?? "").replace(/[  ]/g, " ");
const rows = (b = s) => b.ev("[...document.querySelectorAll('[data-invoices-table] [data-invoice-row]')].map((e) => e.dataset.invoiceRow).join()");
const sectionOf = (n, b = s) => b.ev(`document.querySelector('[data-invoice-row="${n}"]')?.closest('[data-view-section]')?.dataset.viewSection ?? null`);
const dueOf = (n, b = s) => b.ev(`document.querySelector('[data-invoice-row="${n}"]')?.closest('tr').querySelector('[data-due]')?.dataset.due ?? null`);
const heading = async (key, b = s) => clean(await b.ev(`document.querySelector('[data-view-section="${key}"] th[scope=rowgroup]')?.textContent`));
const param = async (k) => new URL(`${base}${await s.url()}`).searchParams.get(k);
const soon = (js) => s.wait(js, 8000).then(() => true, () => false);
const roomy = async (where) => {
  check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  if (!phone) return;
  const small = await s.ev(`[...document.querySelectorAll('[data-only-client], [data-view-bar] button, [data-totals] a, [data-invoices-table] a:not(.dt-main)')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
  check(await s.ev("[...document.querySelectorAll('[data-view-table]')].every((e) => e.scrollWidth <= e.clientWidth + 1)"), `${tag} ${where}: the table fits the phone`);
};

// ---- grouped by state, the default; the money comes from the ledger
await go(`q=${word}`);
await soon("!!document.querySelector('[data-invoice-row]')"); // the page's frame comes before its rows
const summary = clean(await s.ev("document.querySelector('[data-invoices-summary]')?.textContent"));
check(summary === T.summary, `${tag} state: the summary counts invoices, credit notes and the money due ("${summary}")`);
check(await s.ev("[...document.querySelectorAll('[data-view-section]')].map((e) => e.dataset.viewSection).join()") === "unpaid,partial,paid,cancelled,credit", `${tag} state: one section per state, in order`);
for (const [n, key, due] of [[unpaid, "unpaid", 255000], [old, "unpaid", 255000], [partial, "partial", 127500], [paid, "paid", 0], [deposit, "paid", 0], [courier, "unpaid", 0], [cancelled, "cancelled", 0], [credit, "credit", 0]])
  check(await sectionOf(n) === key && await dueOf(n) === String(due), `${tag} state: ${n} is ${key}, ${due / 100} MAD due (${await sectionOf(n)}, ${await dueOf(n)})`);
check((await heading("unpaid")).endsWith(`3 · 5 100 MAD ${T.collect}`), `${tag} state: the unpaid section counts 3 and adds up what is due ("${await heading("unpaid")}")`);
check((await heading("partial")) === `${T.partly}1 · 1 275 MAD ${T.collect}`, `${tag} state: partly paid, only what is left ("${await heading("partial")}")`);
check((await heading("paid")).endsWith(`2 · 0 MAD ${T.collect}`), `${tag} state: nothing left on the paid ones`);
check(await s.ev(`document.querySelector('[data-invoice-row="${cancelled}"]').closest('tr').textContent.includes('${credit}')`), `${tag} state: a cancelled invoice names its credit note`);
check(await s.ev(`document.querySelector('a[href="/admin/invoices/${unpaid}/pdf"]')?.target`) === "_blank", `${tag} state: each row keeps its PDF`);
await roomy("state");
if (shots) await s.shot(`${shots}/invoices-state-${w}-${LANG}.png`);

// ---- a filter from the menu
await s.click("[data-view-filter]");
await s.wait("!!document.querySelector('[role=menuitemcheckbox]')", 4000);
await s.ev(`[...document.querySelectorAll('[role=menuitemcheckbox]')].find((e) => e.textContent.trim() === ${JSON.stringify(T.partly)}).click()`);
check(await soon("new URLSearchParams(location.search).get('f') === 'state:partial'"), `${tag} filter: the address holds it`);
check(await soon("document.querySelectorAll('[data-invoices-table] [data-invoice-row]').length === 1") && await rows() === partial, `${tag} filter: the partly paid invoice only`);
await go(`q=${word}&f=state:paid,state:credit`);
check((await rows()).split(",").sort().join() === [paid, deposit, credit].sort().join(), `${tag} filter: two states at once`);

// ---- by month
await go(`q=${word}&group=month`);
check(await s.ev("[...document.querySelectorAll('[data-view-section]')].map((e) => e.dataset.viewSection).join()") === `${today.slice(0, 7)},${OLD_MONTH}`, `${tag} month: one section per month, newest first`);
check((await heading(OLD_MONTH)).startsWith(T.month) && (await heading(OLD_MONTH)).endsWith(`1 · 2 550 MAD ${T.collect}`), `${tag} month: named, with its count and the money due ("${await heading(OLD_MONTH)}")`);
check((await heading(today.slice(0, 7))).endsWith(`7 · 3 825 MAD ${T.collect}`), `${tag} month: this month's too ("${await heading(today.slice(0, 7))}")`);
await roomy("month");
await go(`q=${word}&f=month:${OLD_MONTH}`);
check(await rows() === old, `${tag} month: the filter keeps that month's invoice only`);
check(await s.ev("document.querySelector('[data-month]')?.dataset.month") === OLD_MONTH, `${tag} month: the accountant's month follows the filter`);

// ---- amount due, no group, kept on reload
await go(`q=${word}&sort=-due`);
await s.click("[data-view-display]");
await s.wait("!!document.querySelector('[role=menuitemradio]')", 4000);
await s.ev(`[...document.querySelectorAll('[role=menuitemradio]')].find((e) => e.textContent.trim() === ${JSON.stringify(T.noGroup)}).click()`);
check(await soon("new URLSearchParams(location.search).get('group') === '' && !document.querySelector('[data-view-section]')"), `${tag} none: one plain list, said in the address`);
const list = await rows();
check(list.startsWith([unpaid, old, partial].join()), `${tag} sort: the most due first (${list})`);
await s.go(`${base}${await s.url()}`);
await s.wait("!!document.querySelector('[data-invoices-table] tr[data-view-row]')", 20000);
check(await s.ev("!document.querySelector('[data-view-section]')") && await rows() === list, `${tag} reload: the same view`);

// ---- by client: billed under two names, one client
await go(`q=${word}&group=client`);
const amal = await sectionOf(unpaid);
check(amal === await sectionOf(old) && amal !== await sectionOf(partial), `${tag} client: one section per client, whatever name is on the invoice`);
await s.click(`[data-only-client="${amal}"]`);
check(await soon(`new URLSearchParams(location.search).get('f') === 'client:${amal}'`), `${tag} client: the heading leads to their invoices only`);
check(await soon("document.querySelectorAll('[data-invoices-table] [data-invoice-row]').length === 2"), `${tag} client: Amal's two invoices, nothing else`);

// ---- a row opens the order's documents
await s.click(`[data-invoices-table] tr:has([data-invoice-row="${unpaid}"]) > td:nth-child(3)`);
check(await soon(`location.pathname === '/admin/orders/${oUnpaid.number}' && location.search.includes('documents')`), `${tag} row: a click anywhere opens the order's documents`);

// ---- old links land on the same list
for (const [was, f] of [
  [`mois=${OLD_MONTH}`, `month:${OLD_MONTH}`],
  [`mois=${OLD_MONTH}&type=avoir`, `month:${OLD_MONTH},state:credit`],
  ["type=facture", `month:${today.slice(0, 7)},state:cancelled,state:paid,state:partial,state:unknown,state:unpaid`],
]) {
  await s.go(`${base}/admin/invoices?${was}`);
  await soon("location.search.includes('f=')");
  check(await param("f") === f && await param("mois") === null && await param("type") === null, `${tag} old link ?${was}: the same invoices (${await param("f")})`);
}

// ---- the accountant: every invoice and the exports; money only where the database shows the order
const a = await open(w, h);
await loginAs(a, base, team.accountant);
await go(`q=${word}`, a);
check((await rows(a)).split(",").length === 8, `${tag} accountant: sees every invoice and credit note`);
const sees = (ok(await (async () => {
  const c = createClient(st.API_URL, st.ANON_KEY, opts);
  ok(await c.auth.signInWithPassword({ email: team.accountant.email, password: team.accountant.password }));
  const f = ok(await c.auth.mfa.listFactors()).totp[0];
  ok(await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: await freshCode(team.accountant.totpSecret) }));
  return c.from("orders").select("id").eq("id", oUnpaid.id);
})())).length === 1;
if (sees) check(await dueOf(unpaid, a) === "255000", `${tag} accountant: the same money due`);
else {
  check(await sectionOf(unpaid, a) === "unknown" && await dueOf(unpaid, a) === "" && await a.ev("!!document.querySelector('[data-invoices-unknown]')"), `${tag} accountant: no access to the order, so the payment is said to be unknown, never guessed`);
  check(await sectionOf(deposit, a) === "paid" && await sectionOf(cancelled, a) === "cancelled", `${tag} accountant: what needs no order is still known`);
}
if (shots) await a.shot(`${shots}/invoices-accountant-${w}-${LANG}.png`);
check(a.errors.length === 0, `${tag} accountant: no console errors${a.errors.length ? `: ${a.errors.slice(0, 2).join(" | ")}` : ""}`);
a.close();

check(s.errors.length === 0, `${tag} no console errors${s.errors.length ? `: ${s.errors.slice(0, 2).join(" | ")}` : ""}`);
s.close();
ok(await svc.from("invoice_settings").update(before).eq("id", 1));
process.exit(done() ? 1 : 0);

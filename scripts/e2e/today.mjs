// What to do today (CON-340): the page /admin ranks what waits, each row leads to its next step, a long
// day folds, and money shows only to those who may see it. No model call. On the local database:
//   npm run db:seed-users && DEV_ROOT=con-340 node scripts/db/dev-root.mjs
//   DEV_ROOT=con-340 node scripts/e2e/today.mjs http://localhost:3112 1440 900 fr   (then 390 844 en)
// SHOTS=/some/dir keeps screenshots. Its orders are promised for 1999, so they lead the list whatever
// the shared database holds; at the end they are paid and their date taken off.
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900", LANG = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), en = LANG === "en", tag = `${w}px ${LANG}`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts), staff = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
ok(await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));

const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
async function order(i, due) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Nadia Today ${run}`, phone: `+2127${run}${String(i).padStart(2, "0")}`, lang: "fr" } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Arche", qty: 1, unit_c: 255000 }] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const n = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: ok(await staff.from("quotes").select("version").eq("id", q.id).single()).version }));
  const { id } = ok(await staff.from("orders").select("id").eq("number", n).single());
  if (due) ok(await svc.from("orders").update({ due_on: due }).eq("id", id).select("id"));
  return { n, id };
}
// thirteen late orders: one more than a group shows whole
const late = [];
for (let i = 0; i < 13; i++) late.push(await order(i, `1999-01-${String(i + 1).padStart(2, "0")}`));
const billed = await order(20, null), invoice = `F-T-T${run}`;
ok(await svc.from("invoices").insert({ number: invoice, kind: "invoice", order_id: billed.id, issued_on: "1999-01-01", lang: "fr", seller: {}, buyer: { name: "Nadia" }, ht_c: 212500, vat_c: 42500, ttc_c: 255000 }).select("id"));
const modelCalls = async () => { const { count, error } = await svc.from("assistant_usage").select("*", { count: "exact", head: true }); if (error) throw error; return count; };

const clean = (x) => String(x ?? "").replace(/[\u00a0\u202f]/g, " ");
const T = en ? { do: "Start order", when: "promised for 01/01/1999", pay: "Collect 2 550 DH, invoice", more: "Show the next", less: "Hide the next" }
  : { do: "Lancer la commande", when: "promise le 01/01/1999", pay: "Encaisser 2 550 DH, facture", more: "Voir les", less: "Masquer les" };
const home = async (b) => { await b.ev(`document.cookie = "adm-lang=${LANG}; Path=/admin; SameSite=Lax"`); await b.go(`${base}/admin`); await b.wait("!!document.querySelector('[data-today]')", 20000); };
const text = async (b, sel) => clean(await b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText`));
const shot = async (b, name) => shots && b.shot(`${shots}/today-${name}-${w}-${LANG}.png`);
const as = async (who) => { const b = await open(w, h); await loginAs(b, base, who); await home(b); return b; };

try {
  const before = await modelCalls();
  // ---- the owner
  const o = await as();
  const first = `[data-today-order="${late[0].n}"]`, row = await text(o, first);
  check(row.includes(`${T.do} ${late[0].n}`) && row.includes(T.when), `${tag} owner: a late order says what to do and the day promised (${row.replace(/\n/g, " / ")})`);
  check(await o.ev(`document.querySelector('${first}').closest('[data-bucket]').dataset.bucket`) === "late", `${tag} owner: it is under "late"`);
  const order13 = await o.ev("[...document.querySelectorAll('[data-bucket=late] [data-today-order]')].map((e) => e.dataset.todayOrder).join()");
  check(order13.startsWith(late.map((x) => x.n).join()), `${tag} owner: the oldest promise first`);
  const bill = `[data-today-invoice="${invoice}"]`;
  check(await o.ev(`!!document.querySelector('${bill}')`), `${tag} owner: the unpaid invoice is listed`);
  check(clean(await o.ev(`document.querySelector('${bill}')?.textContent`)).includes(`${T.pay} ${invoice}`), `${tag} owner: with what is left to collect`);
  check(await o.ev(`document.querySelector('${bill}')?.getAttribute('href')`) === `/admin/orders/${billed.n}?tab=paiements`, `${tag} owner: and opens the order's payments`);
  const inView = (sel) => o.ev(`!!document.querySelector('${sel}')?.checkVisibility()`);
  const last = `[data-today-order="${late[12].n}"]`, more = "[data-bucket=late] [data-today-rest] summary";
  check(!(await inView(last)) && (await text(o, more)).startsWith(T.more), `${tag} owner: a very full group is folded (${await text(o, more)})`);
  await shot(o, "owner");
  await o.click(more);
  check(await o.wait(`document.querySelector('${last}')?.checkVisibility()`, 5000) && (await text(o, more)).startsWith(T.less), `${tag} owner: one tap opens the rest in place`);
  check(!(await o.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} owner: no sideways scroll`);
  const small = await o.ev("[...document.querySelectorAll('[data-bucket] a, [data-bucket] summary, [data-today-over] a')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).length");
  check(small === 0, `${tag} owner: every row and button is 44px to tap (${small} smaller)`);
  await o.ev("document.querySelector('[data-bucket=today], [data-bucket=soon]')?.scrollIntoView(); true");
  await shot(o, "owner-lower");
  await o.click(first);
  check(await o.wait(`location.pathname === '/admin/orders/${late[0].n}'`, 15000), `${tag} owner: the row opens the order`);
  o.close();

  // ---- the atelier follows orders, and does not open the invoices
  const s = await as(team.staff);
  check(await s.ev(`!!document.querySelector('${first}')`) && await s.ev("!document.querySelector('[data-today-invoice]')"), `${tag} staff: the late orders, no invoice`);
  s.close();

  // ---- the artisan: the work promised, no money and no phone
  const a = await as(team.artisan);
  check(!/MAD|\bDH\b/.test(await text(a, "main, [role=main]")) && await a.ev(`!document.querySelector('[data-today-invoice], [data-today-request], [data-follow-quote], [data-today-review], [data-bucket] a[href^="tel:"], [data-bucket] a[href*="wa.me"], [data-today-over] a[href^="/admin/orders"]')`), `${tag} artisan: no money, no phone, nothing from sales`);
  const theirs = await text(a, first);
  check(theirs.includes(`${T.do} ${late[0].n}`) && theirs.includes(T.when), `${tag} artisan: the late order is there, with the day promised (${theirs.replace(/\n/g, " / ")})`);
  check(await a.ev("!document.querySelector('[role=main] [role=alert], main [role=alert]')"), `${tag} artisan: nothing failed to load`);
  check(await a.ev("(document.querySelector('[data-empty-day]')?.getAttribute('href') ?? '/admin/production') === '/admin/production'"), `${tag} artisan: an empty day leads to a page they may open`);
  await shot(a, "artisan");
  await a.click(first);
  check(await a.wait(`location.pathname === '/admin/production' && !!document.querySelector('[data-card="${late[0].n}"]')`, 15000), `${tag} artisan: the row opens it in Production`);
  a.close();

  check(await modelCalls() === before, `${tag}: not one model call`);
} finally {
  for (const x of [...late, billed]) ok(await svc.from("orders").update({ due_on: null }).eq("id", x.id).select("id"));
  ok(await staff.rpc("record_payment", { p_order: billed.id, p_kind: "deposit", p_method: "cash", p_amount: 255000, p_on: new Date().toISOString().slice(0, 10), p_note: null }));
}
process.exit(done() ? 1 : 0);

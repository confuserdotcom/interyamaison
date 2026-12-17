// CON-133: the Orders list as a view. Filter, group (or no group), a client's own orders from their
// heading, "show more" in a long section, the view kept on reload, and the tick box only on ready
// orders. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/orders-view.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 en). SHOTS=/some/dir keeps screenshots. Nothing goes to the clients.
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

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
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" }); };

// ---- orders for clients sharing a word only this run uses (letters only: the search reads digits as a phone)
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const word = `Vue${[...run].map((d) => "abcdefghij"[Number(d)]).join("")}`;
const spec = { room: "bathroom", wall: "cream", shape: "arch", custom: null, width: 60, height: 120, frame: "oak", thickness: "regular",
  glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 110, qty: 1, ww: 300, wh: 260 };
async function order(name, i, status, due = null) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "configurator", name, phone: `+2127${run}${String(i).padStart(2, "0")}`, lang: "fr", design: { v: 1, query: "s=arch", spec } } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
    { kind: "item", label: "Arche", detail: "60 × 120 cm", qty: 1, unit_c: 100000, design: { v: 1, query: "s=arch", spec } },
  ] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
  // straight to the state under test: the workshop's steps have their own e2e
  ok(await svc.from("orders").update({ status, due_on: due, ...(status === "cancelled" && { cancelled_at: new Date().toISOString(), cancel_reason: "e2e" }) }).eq("number", on));
  return on;
}
// Hiba has two orders (one phone), one late; Karim's is promised next week; Lina's is cancelled
const late = await order(`Hiba ${word}`, 1, "ready", day(-3));
const second = await order(`Hiba ${word}`, 1, "ready");
const karim = await order(`Karim ${word}`, 2, "in_production", day(9));
const lina = await order(`Lina ${word}`, 3, "cancelled");
// 58 more open orders: with Hiba's and Karim's, 61 in "En cours", one past what a section shows at once
for (let i = 0; i < 58; i += 10) {
  await Promise.all(Array.from({ length: Math.min(10, 58 - i) }, (_, k) => order(`Client${"abcdefghij"[(i + k) % 10]} ${word}`, 10 + i + k, "in_production")));
}
const OPEN = 61, ALL = 62;

const T = en
  ? { orders: (n) => `${n} orders`, late: "1 late", more: (n) => `Show ${n} more`, noGroup: "No grouping", only: "Only their orders" }
  : { orders: (n) => `${n} commandes`, late: "1 en retard", more: (n) => `Voir ${n} de plus`, noGroup: "Aucun groupe", only: "Ses commandes seulement" };

const s = await open(w, h);
await loginAs(s, base, team.staff);
const go = async (qs) => {
  await s.go(`${base}/admin/orders?${qs}${qs ? "&" : ""}lang=${LANG}`);
  await s.wait("!!document.querySelector('[data-orders]')", 20000);
};
const rows = () => s.ev("document.querySelectorAll('[data-orders-table] tr[data-view-row]').length");
const sectionOf = (n) => s.ev(`document.querySelector('[data-order-number="${n}"]')?.closest('[data-view-section]')?.dataset.viewSection ?? null`);
const params = async () => Object.fromEntries(new URL(`${base}${await s.url()}`).searchParams);
const roomy = async (where) => {
  check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  if (!phone) return;
  const small = await s.ev(`[...document.querySelectorAll('[data-view-more], [data-only-client], [data-view-bar] button, [data-select-box]')].filter((e) => e.offsetParent)
    .map((e) => e.closest('label') ?? e).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
};

// ---- grouped by stage, the default
await go(`q=${word}`);
const summary = await s.ev("document.querySelector('[data-orders-summary]')?.textContent ?? ''");
check(summary.includes(T.orders(ALL)) && summary.includes(T.late), `${tag} stage: the summary counts the orders and the late one ("${summary}")`);
check(await sectionOf(karim) === null, `${tag} stage: the oldest open orders wait behind "show more"`);
check(await sectionOf(lina) === "cancelled", `${tag} stage: a cancelled order sits in its own section`);
check(await s.ev("[...document.querySelectorAll('[data-view-section]')].map((e) => e.dataset.viewSection).join()") === "open,cancelled", `${tag} stage: sections follow the stages' order, empty ones left out`);
check(await rows() === 50 + 1, `${tag} stage: a long section shows 50 rows at first`);
const more = await s.ev("document.querySelector('[data-view-section=\"open\"] [data-view-more]')?.textContent.trim() ?? ''");
check(more === T.more(OPEN - 50), `${tag} stage: the section says how many more ("${more}")`);
await roomy("stage");
if (shots) await s.shot(`${shots}/orders-stage-${w}-${LANG}.png`);
await s.click("[data-view-section=\"open\"] [data-view-more]");
check(await s.wait(`document.querySelectorAll('[data-orders-table] tr[data-view-row]').length === ${ALL}`, 4000).then(() => true, () => false), `${tag} stage: "show more" shows the rest`);
check(await s.ev("!document.querySelector('[data-view-more]')"), `${tag} stage: and the button goes`);
check(await sectionOf(late) === "open" && await sectionOf(karim) === "open", `${tag} stage: the open orders sit under "En cours"`);

// ---- the tick box: only on ready orders
const box = (n) => `tr:has([data-order-number="${n}"]) input[data-select-box]`;
check(await s.ev(`!!document.querySelector('${box(late)}') && !!document.querySelector('${box(second)}')`), `${tag} select: ready orders carry a box`);
check(!(await s.ev(`!!document.querySelector('${box(karim)}')`)), `${tag} select: an order in the workshop has none`);
await s.click(box(late));
check(await s.wait("!!document.querySelector('[data-selection-bar]')", 3000).then(() => true, () => false), `${tag} select: ticking shows the bar`);
check((await s.url()).startsWith("/admin/orders?"), `${tag} select: ticking does not open the order`);
await s.click(box(late));

// ---- no group, from the menu, kept on reload
await s.click("[data-view-display]");
await s.wait(`[...document.querySelectorAll('[role=menuitemradio]')].some((e) => e.textContent.trim() === ${JSON.stringify(T.noGroup)})`, 3000);
await s.ev(`[...document.querySelectorAll('[role=menuitemradio]')].find((e) => e.textContent.trim() === ${JSON.stringify(T.noGroup)}).click()`);
check(await s.wait("new URLSearchParams(location.search).get('group') === ''", 6000).then(() => true, () => false), `${tag} none: the address says "no group"`);
check(await s.wait("!document.querySelector('[data-view-section]') && !!document.querySelector('[data-orders-table] tr[data-view-row]')", 6000).then(() => true, () => false), `${tag} none: one plain list`);
await s.go(`${base}${await s.url()}`);
await s.wait("!!document.querySelector('[data-orders-table] tr[data-view-row]')", 20000);
check(await s.ev("!document.querySelector('[data-view-section]')"), `${tag} none: a reload keeps it`);

// ---- by client: a client's heading leads to their orders only
await go(`q=${word}&group=client`);
check(await sectionOf(late) === await sectionOf(second) && await sectionOf(late) !== await sectionOf(karim), `${tag} client: one section per client, by phone`);
const only = `[data-view-section="${await sectionOf(late)}"] [data-only-client]`;
check(await s.ev(`document.querySelector('${only}')?.textContent.trim()`) === T.only, `${tag} client: the heading offers their orders only`);
await roomy("client");
if (shots) await s.shot(`${shots}/orders-client-${w}-${LANG}.png`);
await s.click(only);
check(await s.wait("new URLSearchParams(location.search).get('f')?.startsWith('client:')", 8000).then(() => true, () => false), `${tag} client: the address holds the client`);
await s.wait("document.querySelectorAll('[data-orders-table] tr[data-view-row]').length === 2", 8000);
check(await rows() === 2, `${tag} client: Hiba's two orders, nothing else`);
check(await s.ev("!document.querySelector('[data-only-client]')"), `${tag} client: no more "only" link once filtered`);
check(await s.ev("[...document.querySelectorAll('[data-view-chip]')].some((e) => e.dataset.viewChip.startsWith('client:'))"), `${tag} client: a chip names the filter, to clear it`);

// ---- filters and sort in the address
await go(`q=${word}&f=promised:overdue`);
check(await rows() === 1 && await s.ev(`!!document.querySelector('[data-order-number="${late}"]')`), `${tag} filter: "late" finds the late order only`);
await go(`q=${word}&f=stage:cancelled`);
check(await rows() === 1 && await s.ev(`!!document.querySelector('[data-order-number="${lina}"]')`), `${tag} filter: "cancelled" finds Lina's`);
await go(`q=${word}&sort=due&group=`);
const order1 = await s.ev("[...document.querySelectorAll('[data-orders-table] [data-order-number]')].slice(0, 2).map((e) => e.dataset.orderNumber).join()");
check(order1 === `${late},${karim}`, `${tag} sort: by promised date, soonest first, undated last (${order1})`);
check((await params()).sort === "due", `${tag} sort: the address holds the sort`);

// ---- a column hidden from Affichage stays hidden after a reload (CON-176)
await go(`q=${word}`);
const heads = () => s.ev("[...document.querySelectorAll('[data-orders-table] thead th')].filter((e) => e.checkVisibility()).map((e) => e.textContent.trim()).join('|')");
const before = (await heads()).split("|").length;
await s.click("[data-view-display]");
check(await s.wait("!!document.querySelector('[data-view-column=\"created\"]')", 3000), `${tag} columns: Affichage lists the columns`);
await s.ev("document.querySelector('[data-view-column=\"created\"]').click()");
await s.key("Escape");
check(await s.wait("new URLSearchParams(location.search).get('hide') === 'created'", 6000), `${tag} columns: the address holds the hidden column`);
await s.go(`${base}${await s.url()}`);
await s.wait("!!document.querySelector('[data-orders-table] tr[data-view-row]')", 20000);
// the reload drops ?lang=, so the headers may read in either language; a phone already hides the date
const after = await heads();
check(!/Passée le|Placed/.test(after) && /Commande|Order/.test(after) && after.split("|").length === before - (phone ? 0 : 1),`${tag} columns: after a reload the date column is gone, the order number stays (${after})`);

// ---- an old link still lands on the same list
await s.go(`${base}/admin/orders?stage=delivered&source=atelier`);
await s.wait("location.search.includes('f=')", 15000);
check(new URLSearchParams((await s.url()).split("?")[1]).get("f") === "source:atelier,stage:delivered", `${tag} legacy: ?stage=&source= become the filters`);

check(s.errors.length === 0, `${tag} no console errors${s.errors.length ? `: ${s.errors.slice(0, 2).join(" | ")}` : ""}`);
s.close();
process.exit(done() ? 1 : 0);

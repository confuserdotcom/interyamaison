// CON-124: ticking ready orders on Commandes and planning their delivery together. Against a
// local build with a local database:
//   npm run db:seed-users && node scripts/e2e/bulk-orders.mjs http://localhost:3192 1440 900
// Only "Prête" orders carry a box. Two ticked, one day and one slot, one delivery each; an order
// someone else planned meanwhile is refused, not planned twice. Nothing goes to the clients.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 640;
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- four accepted orders for clients sharing a word only this run uses (letters only: the
// search reads digits as a phone number)
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const word = `Tour${[...run].map((d) => "abcdefghij"[Number(d)]).join("")}`;
const spec = { room: "bathroom", wall: "cream", shape: "arch", custom: null, width: 60, height: 120, frame: "oak", thickness: "regular",
  glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 110, qty: 1, ww: 300, wh: 260 };
async function order(name, i, status) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "configurator", name, phone: `+2127${run}${i}${i}`, lang: "fr", design: { v: 1, query: "s=arch", spec } } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
    { kind: "item", label: "Arche", detail: "60 × 120 cm", qty: 1, unit_c: 100000, design: { v: 1, query: "s=arch", spec } },
  ] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
  // straight to the step under test: the workshop's steps have their own e2e
  ok(await svc.from("orders").update({ status }).eq("number", on));
  return on;
}
const orders = [
  await order(`Hiba ${word}`, 1, "ready"),
  await order(`Ilyas ${word}`, 2, "ready"),
  await order(`Jamila ${word}`, 3, "ready"),
  await order(`Karim ${word}`, 4, "in_production"),
];
const idOf = async (n) => ok(await svc.from("orders").select("id").eq("number", n).single()).id;
const deliveriesOf = async (n) => ok(await svc.from("deliveries").select("mode, status, planned_on, slot").eq("order_id", await idOf(n)));
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" }); };

const row = (n) => (phone ? `li[data-order="${n}"]` : `tr[data-order-row="${n}"]`);
const box = (n) => `${row(n)} input[data-select-box]`;
const count = () => sleep(150).then(() => s.ev("document.querySelector('[data-selection-count]')?.textContent ?? ''"));
const toast = (re) => s.wait(`[...document.querySelectorAll('[data-sonner-toast], [role=status], li[role=status]')].some((e) => ${re}.test(e.textContent))`, 6000);
const roomy = async (where) => {
  check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  if (!phone) return;
  const small = await s.ev(`[...document.querySelectorAll('[data-selection-bar] button, [data-select-box]')].filter((e) => e.offsetParent)
    .map((e) => e.closest('label') ?? e).filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
};
const fill = (sel, v) => s.ev(`(() => { const e = document.querySelector('${sel}'); const set = Object.getOwnPropertyDescriptor(e.constructor.prototype, 'value').set; set.call(e, '${v}'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return e.value; })()`);

const s = await open(w, h);
await loginAs(s, base, team.staff);

await s.go(`${base}/admin/orders?q=${word}`);
check(await s.wait(`document.querySelectorAll('${phone ? "li[data-order]" : "tr[data-order-row]"}').length === 4`), `${tag} list: the four test orders are listed`);
check(await s.ev(`!!document.querySelector('${box(orders[0])}')`), `${tag} list: a ready order carries a box`);
check(!(await s.ev(`!!document.querySelector('${box(orders[3])}')`)), `${tag} list: an order still in the workshop has none`);
check(await s.ev(`document.querySelector('${box(orders[0])}').getAttribute('aria-label')`) === `Sélectionner ${orders[0]} Hiba ${word}`, `${tag} list: each box names its order and client`);
check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} list: no bar while nothing is ticked`);

await s.click(box(orders[0]));
await s.click(box(orders[1]));
check((await count()) === "2 sélectionnés", `${tag} list: two orders ticked`);
check((await s.url()).startsWith("/admin/orders?"), `${tag} list: ticking does not open the order`);
await roomy("list, ticked");
if (shots) await s.shot(`${shots}/orders-ticked-${w}.png`);

// someone else plans the second order's delivery first
ok(await staff.rpc("save_delivery", { p_id: null, p_version: 0, p_order: await idOf(orders[1]),
  p: { mode: "courier", courier: "Amana", planned_on: day(1), items: [] } }));

await s.click("[data-bulk-plan]");
check(await s.wait("!!document.querySelector('[data-bulk-plan-form]')", 3000), `${tag} sheet: planning opens a sheet first`);
check(await s.ev("!!document.querySelector('[aria-label^=\"Livrer 2 commandes\"]')"), `${tag} sheet: it says how many`);
if (shots) await s.shot(`${shots}/orders-sheet-${w}.png`);
// a day gone by stays in the sheet with its reason
await fill("[data-bulk-plan-form] input[name=planned_on]", day(-3));
await s.ev("document.querySelector('[data-bulk-plan-form] input[name=planned_on]').removeAttribute('min')");
await s.click("[data-bulk-plan-go]");
check(await s.wait("document.querySelector('[data-bulk-plan-form] [role=alert]')?.textContent.includes('passé')", 6000), `${tag} sheet: a day gone by is refused in the sheet`);
check((await deliveriesOf(orders[0])).length === 0, `${tag} sheet: and nothing was planned`);

await fill("[data-bulk-plan-form] input[name=planned_on]", day(2));
await fill("[data-bulk-plan-form] select[name=slot]", "morning");
await s.click("[data-bulk-plan-go]");
check(await toast("/1 livraison prévue, 1 refusée/"), `${tag} plan: the toast says one planned, one refused`);
check(await toast(`/${orders[1]}/`),`${tag} plan: and names the refused order`);
const d0 = await deliveriesOf(orders[0]);
check(d0.length === 1 && d0[0].mode === "van" && d0[0].status === "planned" && d0[0].planned_on === day(2) && d0[0].slot === "morning", `${tag} plan: the first order has one van delivery on that day, in the morning`);
const d1 = await deliveriesOf(orders[1]);
check(d1.length === 1 && d1[0].mode === "courier", `${tag} plan: the order planned meanwhile kept its courier, not planned twice`);
check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} plan: the selection empties after planning`);
check(!(await s.ev("[...document.querySelectorAll('[data-sonner-toast], [role=status]')].some((e) => /Annuler/.test(e.textContent))")), `${tag} plan: no Annuler on the toast`);

// one order by keyboard on a desktop: focus its row, x, then plan without a question
if (!phone) {
  await s.ev(`document.querySelector('${row(orders[2])} a.dt-main').focus()`);
  await s.key("x");
  check((await count()) === "1 sélectionné", `${tag} keys: x ticks the focused order`);
  await s.key("Escape");
  check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} keys: Escape lets go`);
}
await s.click(box(orders[2]));
await s.click("[data-bulk-plan]");
await s.wait("!!document.querySelector('[data-bulk-plan-form]')", 3000);
check(await s.ev("!!document.querySelector('[aria-label^=\"Livrer 1 commande\"]')"), `${tag} one: the sheet says one order`);
await s.click("[data-bulk-plan-go]");
check(await toast("/1 livraison prévue\\./"), `${tag} one: planned for today`);
const d2 = await deliveriesOf(orders[2]);
check(d2.length === 1 && d2[0].planned_on === day(0) && d2[0].slot === null, `${tag} one: today, the moment left open`);

s.close();
process.exit(done());

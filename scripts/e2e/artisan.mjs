// The artisan's pages (CON-435): Production, Livraisons, Agenda and Stock show the real work, no amount
// anywhere, and no link leads to a page that refuses them. On the local database:
//   node scripts/e2e/artisan.mjs http://localhost:3112 1440 900 fr   (then 390 844 en)
// It makes its own staff, artisan, order and delivery, and removes the people at the end.
// SHOTS=/some/dir keeps screenshots.
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900", LANG = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), en = LANG === "en", tag = `${w}px ${LANG}`;
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts), staff = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
const users = [];
async function person(role) {
  const u = { email: `vue-${role}-${run}@interya.test`, password: `vue-${run}-password` };
  u.id = ok(await svc.auth.admin.createUser({ ...u, email_confirm: true })).user.id;
  users.push(u.id);
  ok(await svc.from("profiles").insert({ id: u.id, full_name: `Vue ${role}`, role }).select("id"));
  return u;
}
const s = await person("staff"), a = await person("artisan");
ok(await staff.auth.signInWithPassword(s));
async function order(i, status) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Yto ${run}`, phone: `+2127${run}0${i}`, lang: "fr", city: "Oujda" } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir arche", qty: 1, unit_c: 255000 }] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const n = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: ok(await staff.from("quotes").select("version").eq("id", q.id).single()).version }));
  const { id } = ok(await staff.from("orders").select("id").eq("number", n).single());
  ok(await svc.from("orders").update({ status, due_on: today }).eq("id", id).select("id"));
  return { n, id };
}

const b = await open(w, h);
let trip;
try {
  const making = await order(1, "in_production"), waits = await order(2, "ready"), leaving = await order(3, "ready");
  const items = ok(await staff.from("order_items").select("id").eq("order_id", leaving.id)).map((i) => i.id);
  ok(await staff.rpc("save_delivery", { p_id: null, p_version: null, p_order: leaving.id, p: { mode: "courier", courier: "Amana", planned_on: today, fee_c: 4500, cod_c: 100000, city: "Berkane", items } }));
  trip = ok(await svc.from("deliveries").select("id").eq("order_id", leaving.id).single()).id;

  await loginAs(b, base, a);
  await b.ev(`document.cookie = "adm-lang=${LANG}; Path=/admin; SameSite=Lax"`);
  const links = new Map();
  /** opens a page and looks it over: no refusal, no amount, no error, fits; its links are kept for later */
  const look = async (path, ready, name) => {
    await b.go(`${base}${path}`);
    check(await b.wait(ready, 15000) && !(await b.url()).includes("refuse"), `${tag} ${name}: opens`);
    const text = await b.ev("document.querySelector('main, [role=main]').innerText");
    check(!/MAD|encaisser|to collect|DH\b/i.test(text), `${tag} ${name}: no amount and nothing about money`);
    check(!(await b.ev("!!document.querySelector('main .alert-bad, [role=main] .alert-bad')")), `${tag} ${name}: nothing failed to load`);
    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
    for (const href of await b.ev("[...document.querySelectorAll('a[href^=\"/admin\"]')].map((e) => e.getAttribute('href'))")) if (!links.has(href)) links.set(href, name);
    if (shots) await b.shot(`${shots}/artisan-${name}-${w}-${LANG}.png`);
    return text;
  };

  const q = `q=${encodeURIComponent(`Yto ${run}`)}`;
  await look("/admin/production", "!!document.querySelector('[data-card]')", "production");
  await look(`/admin/production?${q}`, `!!document.querySelector('[data-card="${making.n}"]')`, "production-mine");
  check(await b.ev(`document.querySelectorAll('[data-card]').length`) === 3, `${tag} production: the three orders of this client are there`);
  check(await b.ev(`document.querySelector('[data-card="${making.n}"]').closest('tr').textContent.includes(${JSON.stringify(en ? "Mirror" : "Miroir")})`), `${tag} production: and what each one is`);
  await look("/admin/deliveries", "!!document.querySelector('[data-delivery-card], [data-waiting]')", "deliveries");
  await look(`/admin/deliveries?${q}`, `!!document.querySelector('[data-delivery-card="${leaving.n}"]')`, "deliveries-mine");
  check(await b.ev(`!!document.querySelector('[data-waiting="${waits.n}"]')`), `${tag} deliveries: the ready order nobody planned is there too`);
  check(await b.ev(`document.querySelector('[data-delivery-card="${leaving.n}"]').closest('tr').textContent.includes('Berkane')`), `${tag} deliveries: where it goes`);
  const cal = await look("/admin/calendar", "!!document.querySelector('[data-calendar]')", "calendar");
  check(cal.includes(leaving.n), `${tag} calendar: today's delivery is on it`);
  await look("/admin/stock", "!!document.querySelector('[data-move-open]')", "stock");
  await b.click("[data-move-open]");
  check(await b.wait("!!document.querySelector('[data-move-form=count]')", 5000) && !(await b.ev("!!document.querySelector('[data-move-kind=receive], [data-move-cost]')")), `${tag} stock: a movement counts or corrects; receiving, and its price, are not offered`);
  if (shots) { await new Promise((r) => setTimeout(r, 600)); await b.shot(`${shots}/artisan-stock-move-${w}-${LANG}.png`); }

  // every kind of page those links lead to, once each: rows of one list all open the same page
  const kinds = new Map();
  for (const [href, from] of links) {
    const key = href.split(/[?#]/)[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[A-Z]+-\d{4}-\d+/, "*");
    if (!/signout|\/pdf|\/bon/.test(key) && !kinds.has(key)) kinds.set(key, [href, from]);
  }
  const refused = [];
  for (const [href, from] of kinds.values()) { await b.go(`${base}${href}`); if (/refuse=|\/login|\/mfa/.test(await b.url())) refused.push(`${from}: ${href}`); }
  check(kinds.size >= 5 && refused.length === 0, `${tag}: none of the ${kinds.size} pages linked from there refuses them (${[...kinds.keys()].join(" ")}${refused.length ? `; refused: ${refused.join(", ")}` : ""})`);
  check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
} finally {
  b.close();
  if (trip) await svc.from("deliveries").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", trip);
  const mine = ok(await svc.from("orders").select("id, clients!inner(name)").eq("clients.name", `Yto ${run}`)).map((o) => o.id);
  if (mine.length) await svc.from("orders").update({ due_on: null, status: "delivered" }).in("id", mine);
  for (const id of users) { await svc.from("profiles").update({ active: false }).eq("id", id); await svc.auth.admin.deleteUser(id); }
}
process.exit(done() ? 1 : 0);

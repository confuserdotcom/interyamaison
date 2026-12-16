// CON-173: the workshop list as a view. Grouped by step with each section's count and how many are
// late, filter and group from the menus, the view kept on reload, "show more" in a long section,
// moving an order on from the list, and old ?col= links. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/production-view.mjs http://localhost:3112 1440 900 fr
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
const staffId = (await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password })).data.user.id;
const ok = ({ data, error }) => { if (error) throw error; return data; };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" }); };

// ---- orders for clients sharing a word only this run uses
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const letters = [...run].map((d) => "abcdefghij"[Number(d)]).join("");
const word = `Fab${letters}`, many = `Lot${letters}`;
const spec = { room: "bathroom", wall: "cream", shape: "arch", custom: null, width: 60, height: 120, frame: "oak", thickness: "regular",
  glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 110, qty: 1, ww: 300, wh: 260 };
const mirror = { kind: "item", label: "Arche", detail: "60 × 120 cm", qty: 1, unit_c: 100000, design: { v: 1, query: "s=arch", spec } };
const neon = { kind: "item", label: "Néon Salam", qty: 1, unit_c: 50000 };
async function order(name, i, status, due, lines = [mirror]) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: `+2127${run}${String(i).padStart(2, "0")}`, lang: "fr" } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: lines }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
  ok(await svc.from("orders").update({ status, due_on: due }).eq("number", on));
  return on;
}
const late = await order(`Hiba ${word}`, 1, "confirmed", day(-3));
const week = await order(`Karim ${word}`, 2, "confirmed", day(0), [neon]);
const both = await order(`Lina ${word}`, 3, "in_production", day(40), [mirror, neon]);
const ready = await order(`Omar ${word}`, 4, "ready", day(-5));
const hold = await order(`Rim ${word}`, 5, "on_hold", null);
// 61 more to start, one past what a section shows at once and more than can move on together
const MANY = 61;
for (let i = 0; i < MANY; i += 10)
  await Promise.all(Array.from({ length: Math.min(10, MANY - i) }, (_, k) => order(`Client${"abcdefghij"[(i + k) % 10]} ${many}`, 10 + i + k, "confirmed", null)));

const T = en
  ? { late: "1 late", neon: "LED neon", promised: "Promised date", more: `Show ${MANY - 50} more`, confirmed: "To start", overdue: "Late" }
  : { late: "1 en retard", neon: "Néon LED", promised: "Date promise", more: `Voir ${MANY - 50} de plus`, confirmed: "À lancer", overdue: "En retard" };

// the language is the person's saved choice: put back at the end
const before = ok(await svc.from("admin_prefs").select("lang").eq("user_id", staffId).maybeSingle())?.lang ?? null;
ok(await svc.from("admin_prefs").upsert({ user_id: staffId, lang: LANG }, { onConflict: "user_id" }));

const s = await open(w, h);
await loginAs(s, base, team.staff);
check(await s.wait(`document.documentElement.lang === "${LANG}"`, 8000), `${tag} the admin reads in ${LANG}`);
const go = async (qs) => {
  await s.go(`${base}/admin/production${qs ? `?${qs}` : ""}`);
  return s.wait("!!document.querySelector('[data-board] [data-view-bar]')", 20000);
};
const rows = () => s.ev("[...document.querySelectorAll('tr[data-view-row] [data-card]')].map((e) => e.dataset.card).join()");
const keys = () => s.ev("[...document.querySelectorAll('[data-view-section]')].map((e) => e.dataset.viewSection).join()");
const head = (k) => s.ev(`document.querySelector('[data-view-section="${k}"] th')?.textContent ?? ''`);
const pick = async (trigger, role, label) => {
  await s.click(trigger);
  const find = `[...document.querySelectorAll('[role=${role}]')].find((e) => e.textContent.trim() === ${JSON.stringify(label)})`;
  check(await s.wait(`!!(${find})`, 4000), `${tag} menu: offers "${label}"`);
  await s.ev(`(${find}).click()`);
};
const reload = async (where) => {
  const seen = [await rows(), await keys(), await s.url()];
  await s.go(`${base}${seen[2]}`);
  await s.wait("!!document.querySelector('tr[data-view-row]')", 20000);
  check(JSON.stringify([await rows(), await keys(), await s.url()]) === JSON.stringify(seen), `${tag} ${where}: a reload shows the same view`);
};
const roomy = async (where) => {
  check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  check(await s.ev("(() => { const e = document.querySelector('[data-view-table]'); return e.scrollWidth <= e.clientWidth + 1; })()"), `${tag} ${where}: the table fits its card`);
  if (!phone) return;
  const small = await s.ev(`[...document.querySelectorAll('[data-board] :is(button, [data-select-box])')].filter((e) => e.offsetParent).map((e) => e.closest('label') ?? e)
    .filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
};
const statusOf = async (n) => ok(await svc.from("orders").select("status").eq("number", n).single()).status;

// ---- by step, the default
await go(`q=${word}`);
check(await keys() === "confirmed,in_production,ready,on_hold", `${tag} step: the sections, in the workshop's order`);
check(await rows() === [late, week, both, ready, hold].join(), `${tag} step: each order in its section, soonest promise first`);
const first = await head("confirmed");
check(first.includes(T.confirmed) && first.includes("2 · ") && first.includes(T.late), `${tag} step: the heading says the count and what is late ("${first}")`);
check(!(await head("ready")).includes("·"), `${tag} step: a ready order is never late`);
check(await s.ev("document.querySelectorAll('tr[data-view-row] input[data-select-box]').length") === 3, `${tag} step: only orders with a next step carry a box`);
await roomy("step");
if (shots) await s.shot(`${shots}/production-step-${w}-${LANG}.png`);

// ---- filter by kind from the menu, kept on reload
await pick("[data-view-filter]", "menuitemcheckbox", T.neon);
check(await s.wait("new URLSearchParams(location.search).get('f') === 'kind:neon'", 8000), `${tag} filter: the address holds it`);
check(await s.wait("document.querySelectorAll('tr[data-view-row]').length === 2", 8000) && await rows() === [week, both].join(), `${tag} filter: both orders with a neon, one of them with a mirror too`);
await s.key("Escape");
await reload("filter");
await go(`q=${word}&f=promised:overdue`);
check(await rows() === late, `${tag} filter: "late" finds the late order only`);
await go(`q=${word}&f=promised:later`);
check(await rows() === both, `${tag} filter: "later" finds the far one`);

// ---- group by promised week from the menu, kept on reload
await go(`q=${word}`);
await pick("[data-view-display]", "menuitemradio", T.promised);
check(await s.wait("new URLSearchParams(location.search).get('group') === 'promised'", 8000) && await s.wait("!!document.querySelector('[data-view-section=\"overdue\"]')", 8000), `${tag} week: grouped by promised week`);
check(await keys() === "overdue,week,later,past,none", `${tag} week: late first, no date last (${await keys()})`);
check((await head("overdue")).startsWith(T.overdue), `${tag} week: the late section is named`);
await roomy("week");
if (shots) await s.shot(`${shots}/production-week-${w}-${LANG}.png`);
await reload("week");
await go(`q=${word}&group=&sort=-due`);
check(await rows() === [both, week, late, ready, hold].join(), `${tag} sort: by promised date, latest first, no date last`);

// ---- a long section, and more ticked than can move on at once
await go(`q=${many}`);
check(await s.ev("document.querySelectorAll('tr[data-view-row]').length") === 50, `${tag} long: 50 rows at first`);
check((await head("confirmed")).includes(String(MANY)), `${tag} long: the heading counts them all`);
check(await s.ev("document.querySelector('[data-view-more]')?.textContent.trim()") === T.more, `${tag} long: the button says how many more`);
await s.click("thead input[data-select-box]");
check(await s.wait("!!document.querySelector('[data-bulk-max]') && document.querySelector('[data-bulk-next]').disabled", 4000), `${tag} long: past 50 ticked, the bar says so and waits`);
await roomy("long, ticked");
if (shots) await s.shot(`${shots}/production-ticked-${w}-${LANG}.png`);
await s.click("[data-selection-clear]");
await s.click("[data-view-more]");
check(await s.wait(`document.querySelectorAll('tr[data-view-row]').length === ${MANY}`, 4000), `${tag} long: "show more" shows the rest`);

// ---- links from before the views
await s.go(`${base}/admin/production?col=late`);
check(await s.wait("new URLSearchParams(location.search).get('f') === 'promised:overdue'", 15000), `${tag} legacy: ?col=late becomes the filter`);
await s.go(`${base}/admin/production?col=in_production&after=x`);
check(await s.wait("new URLSearchParams(location.search).get('f') === 'stage:in_production' && !location.search.includes('after')", 15000), `${tag} legacy: ?col=<step> becomes the filter`);

// ---- moving one on from the list, without opening it
await go(`q=${word}`);
await s.click(`tr:has([data-card="${week}"]) [data-board-move] button`);
check(await s.wait(`!!document.querySelector('[data-view-section="in_production"] [data-card="${week}"]')`, 10000), `${tag} move: the order changes section`);
check((await s.url()).startsWith("/admin/production?") && await statusOf(week) === "in_production", `${tag} move: still on the list, and saved`);

// ---- the list keys: j to a row, x ticks it, Enter opens it
await s.ev("document.activeElement?.blur()");
await s.key("j");
await s.key("x");
check(await s.wait("document.querySelectorAll('tr[data-view-row] input[data-select-box]:checked').length === 1", 3000), `${tag} keys: j then x ticks the first row`);
await s.key("Enter");
check(await s.wait(`location.pathname === "/admin/orders/${late}"`, 15000), `${tag} keys: Enter opens its order`);

await go(`q=${word}zzz`);
check(await s.ev("!!document.querySelector('[data-view-empty] button')"), `${tag} empty: says so and offers to clear`);

check(s.errors.length === 0, `${tag} no console errors${s.errors.length ? `: ${s.errors.slice(0, 2).join(" | ")}` : ""}`);
ok(await svc.from("admin_prefs").update({ lang: before }).eq("user_id", staffId));
s.close();
process.exit(done() ? 1 : 0);

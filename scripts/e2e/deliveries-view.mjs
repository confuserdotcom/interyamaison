// CON-173: the Deliveries list as a view. Grouped by day with each section's count and cash to
// collect, filter and group from the menus, sort, the view kept on reload, "En route" from the
// list, and old ?qui= links. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/deliveries-view.mjs http://localhost:3112 1440 900 fr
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

// ---- ready orders for clients sharing a word only this run uses (letters only: digits read as a phone)
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const word = `Liv${[...run].map((d) => "abcdefghij"[Number(d)]).join("")}`;
async function order(name, i) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: `+2127${run}${String(i).padStart(2, "0")}`, lang: "fr" } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir rond", qty: 1, unit_c: 100000 }] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const number = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
  // straight to ready: the workshop's steps have their own e2e
  const o = ok(await svc.from("orders").update({ status: "ready" }).eq("number", number).select("id").single());
  return { number, id: o.id };
}
async function plan(o, p, ...steps) {
  const id = ok(await staff.rpc("save_delivery", { p_id: null, p_version: 0, p_order: o.id, p: { items: [], ...p } }));
  for (const to of steps) ok(await staff.rpc("delivery_step", { p_id: id, p_to: to, p_signed_by: null, p_signature: null }));
}
const late = await order(`Hiba ${word}`, 1), waiting = await order(`Hiba ${word}`, 1), van = await order(`Karim ${word}`, 2);
const soon = await order(`Lina ${word}`, 3), gone = await order(`Omar ${word}`, 4), arrived = await order(`Rim ${word}`, 5);
await plan(late, { mode: "courier", courier: "Amana", city: "Casablanca", planned_on: day(-2), cod_c: 50000 });
await plan(van, { mode: "van", city: "Oujda", planned_on: day(0), slot: "morning", driver_id: staffId });
await plan(soon, { mode: "courier", courier: "CTM Messagerie", city: "Nador", planned_on: day(4), cod_c: 90000 });
await plan(gone, { mode: "courier", courier: "AMANA", city: "casablanca", planned_on: day(0), cod_c: 30000 }, "out");
await plan(arrived, { mode: "van", city: "Oujda", planned_on: day(0) }, "out", "delivered");

const T = en
  ? { collect: "to collect", courier: "Courier", zone: "Zone", noCity: "City not set", out: "On the way", today: "Today" }
  : { collect: "à encaisser", courier: "Coursier", zone: "Zone", noCity: "Ville à préciser", out: "En route", today: "Aujourd'hui" };

// the language is the person's saved choice: put back at the end
const before = ok(await svc.from("admin_prefs").select("lang").eq("user_id", staffId).maybeSingle())?.lang ?? null;
ok(await svc.from("admin_prefs").upsert({ user_id: staffId, lang: LANG }, { onConflict: "user_id" }));

const s = await open(w, h);
await loginAs(s, base, team.staff);
check(await s.wait(`document.documentElement.lang === "${LANG}"`, 8000), `${tag} the admin reads in ${LANG}`);
const go = async (qs) => {
  await s.go(`${base}/admin/deliveries${qs ? `?${qs}` : ""}`);
  return s.wait("!!document.querySelector('[data-deliveries] [data-view-bar]')", 20000);
};
const rows = () => s.ev("[...document.querySelectorAll('tr[data-view-row] :is([data-delivery-card], [data-waiting])')].map((e) => e.dataset.deliveryCard ?? e.dataset.waiting).join()");
const keys = () => s.ev("[...document.querySelectorAll('[data-view-section]')].map((e) => e.dataset.viewSection).join()");
const head = (k) => s.ev(`document.querySelector('[data-view-section="${k}"] th')?.textContent.replace(/[\\u00a0\\u202f]/g, ' ') ?? ''`);
const param = (k) => s.ev(`new URLSearchParams(location.search).get('${k}')`);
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
  const small = await s.ev(`[...document.querySelectorAll('[data-deliveries] :is(button, [data-only], td:last-child a)')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.getAttribute('aria-label')).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
};

// ---- by day, the default
await go(`q=${word}`);
check(await keys() === "late,today,ready,week,courier,done", `${tag} day: the sections, in reading order (${await keys()})`);
check(await rows() === [late, van, waiting, soon, gone, arrived].map((o) => o.number).join(), `${tag} day: each order in its section`);
const lateHead = await head("late"), weekHead = await head("week");
check(lateHead.includes("1 · 500") && lateHead.includes(T.collect), `${tag} day: "late" says its count and cash ("${lateHead}")`);
check(weekHead.includes("1 · 900"), `${tag} day: so does the week ("${weekHead}")`);
check(!(await head("done")).includes(T.collect), `${tag} day: nothing to collect once delivered`);
const summary = (await s.ev("document.querySelector('[data-deliveries-summary]').textContent")).replace(/[  ]/g, " ");
check(summary.includes("1 700"), `${tag} day: the line above adds up the cash ("${summary}")`);
check(summary.includes(LANG === "en" ? "1 coming up" : "1 à venir"), `${tag} day: and counts the one of another day ("${summary}")`);
await roomy("day");
if (shots) await s.shot(`${shots}/deliveries-day-${w}-${LANG}.png`);

// ---- filter from the menu, kept on reload
await pick("[data-view-filter]", "menuitemcheckbox", T.courier);
check(await s.wait("new URLSearchParams(location.search).get('f') === 'mode:courier'", 8000), `${tag} filter: the address holds it`);
check(await s.wait("document.querySelectorAll('tr[data-view-row]').length === 3", 8000), `${tag} filter: the three parcels`);
await s.key("Escape");
await reload("filter");

// ---- group by zone from the menu, kept on reload; a heading leads to its own deliveries
await go(`q=${word}`);
await pick("[data-view-display]", "menuitemradio", T.zone);
check(await s.wait("new URLSearchParams(location.search).get('group') === 'zone'", 8000) && await s.wait("!!document.querySelector('[data-view-section=\"z-casablanca\"]')", 8000), `${tag} zone: grouped by city`);
check((await head("z-casablanca")).includes("2 · 800"), `${tag} zone: one city however it was typed, with its cash ("${await head("z-casablanca")}")`);
check((await head("none")).includes(T.noCity), `${tag} zone: an order with no city says so ("${await head("none")}")`);
await roomy("zone");
if (shots) await s.shot(`${shots}/deliveries-zone-${w}-${LANG}.png`);
await reload("zone");
await s.click('[data-only="z-casablanca"]');
check(await s.wait("new URLSearchParams(location.search).get('f') === 'zone:z-casablanca'", 8000) && await s.wait("document.querySelectorAll('tr[data-view-row]').length === 2", 8000), `${tag} zone: "only these" keeps the city's two`);

// ---- by courier, by state, by client
await go(`q=${word}&group=courier`);
check(await keys() === `c-amana,d-${staffId},c-ctm-messagerie,none`, `${tag} courier: the couriers, the driver, then nobody chosen (${await keys()})`);
await go(`q=${word}&group=state`);
check(await keys() === "ready,planned,out,delivered", `${tag} state: in their own order`);
await go(`q=${word}&group=client`);
check(await s.ev("document.querySelector('[data-view-section^=\"p-\"]').querySelectorAll('tr[data-view-row]').length") === 2, `${tag} client: Hiba's trip and her ready order together`);

// ---- sort by amount to collect
await go(`q=${word}&group=`);
if (phone) await pick("[data-view-sort]", "menuitemradio", en ? "Amount to collect" : "Montant à encaisser");
else await s.click('[data-sort-key="collect"]');
const sorted = await s.wait("new URLSearchParams(location.search).get('sort') === 'collect'", 8000);
check(sorted, `${tag} sort: the address holds it${sorted ? "" : ` (${await s.url()}; menu: ${await s.ev("[...document.querySelectorAll('[role=menuitemradio]')].map((e) => e.textContent.trim() + ':' + e.getAttribute('aria-checked')).join('|')")})`}`);
if (phone) await s.key("Escape");
await go(`q=${word}&group=&sort=-collect`);
check((await rows()).startsWith([soon, late, gone].map((o) => o.number).join()), `${tag} sort: the most cash first`);

// ---- links from before the views
await s.go(`${base}/admin/deliveries?qui=courier`);
check(await s.wait("new URLSearchParams(location.search).get('f') === 'mode:courier'", 15000), `${tag} legacy: ?qui=courier becomes the filter`);
await s.go(`${base}/admin/deliveries?qui=${encodeURIComponent("c:CTM Messagerie")}`);
check(await s.wait("new URLSearchParams(location.search).get('f') === 'courier:c-ctm-messagerie'", 15000) && await s.wait(`!!document.querySelector('[data-delivery-card="${soon.number}"]')`, 8000), `${tag} legacy: ?qui=c:… finds the courier's parcel`);
await s.go(`${base}/admin/deliveries?qui=${staffId}`);
check(await s.wait(`new URLSearchParams(location.search).get('f') === 'courier:d-${staffId}'`, 15000), `${tag} legacy: ?qui=<driver> becomes the filter`);

// ---- "En route" from the list does not open the order; the row itself does, by keyboard too
await go(`q=${word}`);
await s.click(`tr:has([data-delivery-card="${van.number}"]) [data-quick-out]`);
check(await s.wait(`document.querySelector('[data-delivery-card="${van.number}"]')?.dataset.delivery === "out"`, 10000), `${tag} out: the van leaves`);
check((await s.url()).startsWith("/admin/deliveries?"), `${tag} out: still on the list`);
check(await s.ev(`document.querySelector('tr:has([data-delivery-card="${van.number}"])').textContent.includes(${JSON.stringify(T.out)})`), `${tag} out: the state follows`);
await s.ev("document.activeElement?.blur()");
await s.key("j");
check(await s.ev("document.activeElement?.matches('a.dt-main') ?? false"), `${tag} keys: j goes to the first row`);
await s.key("Enter");
check(await s.wait(`location.pathname === "/admin/orders/${late.number}"`, 15000), `${tag} keys: Enter opens its order`);

// ---- nothing matches, then nothing filtered: the whole list always answers "today"
await go(`q=${word}zzz`);
check(await s.ev("!!document.querySelector('[data-view-empty] button')"), `${tag} empty: says so and offers to clear`);
await go("");
check((await head("today")).startsWith(T.today), `${tag} today: the whole list has its section`);

check(await param("q") === null && s.errors.length === 0, `${tag} no console errors${s.errors.length ? `: ${s.errors.slice(0, 2).join(" | ")}` : ""}`);
ok(await svc.from("admin_prefs").update({ lang: before }).eq("user_id", staffId));
s.close();
process.exit(done() ? 1 : 0);

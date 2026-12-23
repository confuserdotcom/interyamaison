// Phase 8a and CON-187: the manager's dashboard. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/dashboard.mjs http://localhost:3141 390 844
// A request answered in two hours, quoted, ordered and part paid lands on a day of its own in
// the past; the manager opens the dashboard from the home page, picks that day by typing the
// dates, reads the six figures and the four tabs, and downloads each tab's CSV. A day with nothing
// on it says so in words. Staff can't open the dashboard or its export.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const staffId = ok(await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password })).user.id;
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");

// ---- a day of its own in the past, and what happened on it
const D = new Date(Date.UTC(2000, 0, 1) + Math.floor(Math.random() * 7000) * 86_400_000).toISOString().slice(0, 10);
const at = (hm) => `${D}T${hm}:00+01:00`;
const set = async (table, id, values) => ok(await svc.from(table).update(values).eq("id", id));
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const DESIGN = { v: 1, query: "shape=round", spec: { shape: "round", width: 70, height: 70, frame: "oak", glass: "bronze", led: "none", bevel: false, antifog: true, qty: 1 } };
const a = ok(await svc.rpc("submit_request", { p: { source: "configurator", name: `Nadia ${run}`, phone: phone(), lang: "fr", city: "Oujda", design: DESIGN } }))[0];
const ev = ok(await staffDb.from("request_events").insert({ request_id: a.id, kind: "call", outcome: "quote_given" }).select("id").single());
await set("requests", a.id, { created_at: at("09:00"), first_reply_at: at("11:00") });
await set("request_events", ev.id, { at: at("11:00") });
const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: a.id, p_lines: [{ kind: "item", label: "Miroir rond 70", qty: 1, unit_c: 300000, design: DESIGN }] }));
const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
const q2 = ok(await staffDb.from("quotes").select("id, version").eq("id", q.id).single());
const on = ok(await staffDb.rpc("accept_quote", { p_id: q2.id, p_version: q2.version }));
const o = ok(await svc.from("orders").select("id").eq("number", on).single());
await set("quotes", q.id, { sent_at: at("12:00") });
await set("orders", o.id, { created_at: at("13:00"), due_on: D });
const pay = ok(await staffDb.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 100000, p_on: new Date().toISOString().slice(0, 10), p_note: null }));
await set("payments", pay, { received_on: D });
const b2 = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Youssef ${run}`, phone: phone(), lang: "fr", message: "Un miroir de salle de bain" } }))[0];
await set("requests", b2.id, { created_at: at("15:00") });

// ---- the busiest day the sales tab can have, the day after: a request from every source and a
// payment by every method, so "fits one screen" is checked on rows this test makes (CON-322)
const D2 = new Date(Date.parse(D) + 86_400_000).toISOString().slice(0, 10);
for (const source of ["configurator", "contact", "pro", "whatsapp", "phone", "showroom", "other"]) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Source ${source} ${run}`, phone: phone(), lang: "fr", message: "Un miroir" } }))[0];
  await set("requests", r.id, { source, created_at: `${D2}T10:00:00+01:00` });
}
const METHODS = ["cmi", "cash", "transfer", "cod", "card_terminal", "cheque"];
for (const [i, method] of METHODS.entries()) {
  const id = ok(await staffDb.rpc("record_payment", { p_order: o.id, p_kind: "balance", p_method: "cash", p_amount: 6000 - i * 1000, p_on: new Date().toISOString().slice(0, 10), p_note: null }));
  await set("payments", id, { method, received_on: D2 });
}

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button:not(.link-btn), ${scope} a.btn, ${scope} .chip, ${scope} input:not([type=hidden]), ${scope} select, ${scope} textarea`)})]
    .filter((e) => e.offsetParent).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
// figures group thousands with a narrow no-break space: read them as plain spaces
const text = async (b, sel) => String(await b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`)).replace(/[\u202f\u00a0]/g, " ");
// the shared sign-in (it waits for the form, then for a settled page, CON-361), and a line that says
// whether it got past the two-step code, so a failed sign-in is named here and not later (CON-399)
const login = async (b, who) => check(signedIn(await loginAs(b, base, who)), `${tag} sign-in: ${who.email}`);
const fetchText = (b, url) => b.ev(`fetch(${JSON.stringify(url)}, { redirect: "manual" }).then(async (r) => ({ status: r.status, type: r.headers.get("content-type") ?? "", disp: r.headers.get("content-disposition") ?? "", ...(r.type === "opaqueredirect" ? { body: "", bom: false } : await r.arrayBuffer().then((a) => { const u = new Uint8Array(a); return { bom: u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf, body: new TextDecoder().decode(u) }; })) }))`);

// ---- the manager: from home to the dashboard (this month by default)
const m = await open(w, h);
await login(m, team.manager);
// Today streams in after the URL changes (loading.tsx): wait for it
check(await m.wait("!!document.querySelector('[data-dashboard-link]')", 10000), `${tag} home: the manager sees "Tableau de bord"`);
await m.click("[data-dashboard-link]");
check(await m.wait("location.pathname === '/admin/dashboard'", 10000), `${tag} home: the link opens the dashboard`);
// the address changes before the page has drawn (CON-256): wait for what is read below, not the address
const drawn = "document.querySelectorAll('[data-figures] [data-stat]').length === 6 && document.querySelectorAll('[data-dash-tabs] a').length === 4 && !!document.querySelector('[data-tab-panel]')";
check(await m.wait(drawn, 15000), `${tag} dashboard: has drawn its figures, tabs and panel`);
check(await m.ev(`document.querySelector('.chip[aria-current="page"]')?.textContent`) === "Ce mois", `${tag} dashboard: this month by default`);
check(await m.ev(`[...document.querySelectorAll('[data-figures] [data-stat]')].map((e) => e.dataset.stat).join()`) === "received,to-collect,confirmed,reply,late,margin", `${tag} dashboard: six figures on top`);
check(await m.ev(`document.querySelectorAll('[data-dash-tabs] a').length`) === 4 && await m.ev(`document.querySelector('[data-dash-tabs] a[aria-current="true"]')?.getAttribute("href")`) === "/admin/dashboard?p=month&tab=sales", `${tag} dashboard: four tabs, Ventes open`);
check(await m.ev(`(() => { const s = document.querySelector('nav[data-nav="side"]'); return !s || s.querySelector('[aria-current="page"]')?.getAttribute('href') === "/admin/dashboard"; })()`), `${tag} dashboard: "Tableau de bord" is current in the menu`);
await screen(m, "dashboard (month)");

// ---- type the day's dates
// a date field takes its value from the picker, not typed text: set it as the picker does
const setDate = (sel, v) => m.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); return e.value === ${JSON.stringify(v)}; })()`);
check(await setDate('[data-period-form] input[name="from"]', D) && await setDate('[data-period-form] input[name="to"]', D), `${tag} dashboard: both dates set`);
await m.click('[data-period-form] button');
check(await m.wait(`location.search.includes("p=custom") && document.querySelector('[data-period]')?.dataset.period === "${D}/${D}"`, 10000), `${tag} dashboard: the typed day is the period`);
await screen(m, "dashboard (one day)");
check((await text(m, '[data-stat="received"] .stat-value')) === "1 000 MAD", `${tag} money: 1 000 MAD received`);
check((await text(m, '[data-stat="confirmed"] .stat-value')) === "3 000 MAD", `${tag} money: 3 000 MAD confirmed`);
check((await text(m, '[data-stat="confirmed"]')).includes("1 commande"), `${tag} money: one order`);
check((await text(m, '[data-fact="quoted"]')).includes("3 000 MAD") && (await text(m, '[data-fact="quoted"]')).includes("· 1"), `${tag} money: one quote sent, 3 000 MAD`);
check((await text(m, '[data-method="cash"]')).includes("1 000 MAD"), `${tag} money: received in cash`);
check((await text(m, '[data-section="funnel"] [data-bar="requests"]')).includes("2"), `${tag} funnel: two requests`);
check((await text(m, '[data-section="funnel"] [data-bar="ordered"]')).includes("100 %"), `${tag} funnel: the quoted request was ordered (100 % from the step before)`);
check((await text(m, '[data-stat="reply"] .stat-value')) === "2 h", `${tag} speed: first reply in 2 h`);
// the figure counts every late order; "promise sur la période" is this day's own
check((await text(m, '[data-stat="late"]')).includes("dont 1 sur la période"), `${tag} late: the order due that day is counted as late`);
check((await text(m, '[data-section="sources"]')).includes("Configurateur"), `${tag} sources: the configurator`);
const summary = '[data-chart="received"] summary';
check((await text(m, '[data-chart="received"] [data-chart-total]')) === "1 000 MAD", `${tag} chart: the figure above the chart is the money received`);
const row = String(await m.ev(`document.querySelector('[data-chart="received"] tbody tr')?.textContent`)).replace(/\s/g, " ");
check(row.startsWith(String(Number(D.slice(8)))) && row.includes("1 000 MAD"), `${tag} chart: the first row says its day and amount (${row})`);
// just after the server starts the page may still be settling: click once the link has stopped moving
await m.wait(`(() => { const y = document.querySelector(${JSON.stringify(summary)}).getBoundingClientRect().y, still = window.__y === y; window.__y = y; return still; })()`, 5000);
await m.click(summary);
check((await text(m, '[data-chart="received"] table')).includes("1 000 MAD"), `${tag} chart: "Voir les chiffres" shows the table`);

// ---- each tab keeps the period
const tab = async (name) => {
  await m.ev(`document.querySelector('[data-dash-tabs] a[href$="tab=${name}"]').scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" })`);
  await m.wait(`(() => { const e = document.querySelector('[data-dash-tabs] a[href$="tab=${name}"]'), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`, 5000);
  await m.click(`[data-dash-tabs] a[href$="tab=${name}"]`);
  const open = await m.wait(`!!document.querySelector('[data-tab-panel="${name}"]') && document.querySelectorAll('[data-tab-panel]').length === 1`, 10000);
  check(open && await m.ev(`document.querySelector('[data-period]').dataset.period === "${D}/${D}" && location.search.includes("tab=${name}")`), `${tag} tab ${name}: opens, and keeps the day`);
  await screen(m, `dashboard, ${name}`);
};
await tab("sells");
check((await text(m, '[data-dim="shape"]')).includes("Ronde"), `${tag} sells: the round mirror`);
check((await text(m, '[data-dim="option"]')).includes("Anti-buée"), `${tag} sells: with anti-fog`);
check((await text(m, '[data-dim="cities"]')).includes("Oujda"), `${tag} sells: from Oujda`);
await tab("speed");
check(await m.ev(`!!document.querySelector('[data-staff-row="${staffId}"]')`), `${tag} staff: the person who called`);
check((await text(m, '[data-chart="reply-24h"]')).includes("1 sur 1"), `${tag} speed: 1 of 1 answered within a day`);
check(await m.ev(`document.querySelectorAll('[data-late-order]').length <= 6 && (document.querySelectorAll('[data-late-order]').length < 6 || !!document.querySelector('[data-late-all]') || document.querySelector('[data-stat="late"] .stat-value').textContent === "6")`), `${tag} speed: six late orders at most, then a link to all of them`);
await tab("stock");
check((await text(m, '[data-fact="sales"]')).includes("3 000 MAD"), `${tag} stock: the sales the margin is worked out on`);

// ---- every figure opens a list that answers
for (const id of ["received", "to-collect", "confirmed", "reply", "late", "margin"]) {
  const href = await m.ev(`document.querySelector('[data-figures] [data-stat="${id}"]').getAttribute("href")`);
  const r = await m.ev(`fetch(${JSON.stringify(href)}).then((r) => ({ ok: r.ok, at: new URL(r.url).pathname + new URL(r.url).search }))`);
  check(r.ok && !r.at.includes("refuse") && r.at.split("?")[0] === href.split("?")[0], `${tag} figure ${id}: opens ${href}`);
}

// ---- the CSV
check(await m.ev(`document.querySelector('[data-csv]').getAttribute("href") === "/admin/dashboard/export?p=custom&from=${D}&to=${D}&tab=stock"`), `${tag} csv: the button exports the open tab`);
const file = (name) => fetchText(m, `/admin/dashboard/export?tab=${name}&p=custom&from=${D}&to=${D}`);
const csv = await file("sales");
check(csv.status === 200 && csv.type.startsWith("text/csv") && csv.disp.includes(`interya-ventes-${D}-${D}.csv`), `${tag} csv: a file named for the tab and the day`);
check(csv.bom && csv.body.includes("Encaissé;1000;") && csv.body.includes("Devis envoyés;3000;1"), `${tag} csv: semicolons, dirhams, a byte-order mark (${JSON.stringify(csv.body.slice(0, 160))})`);
check(["Argent", "Dans le temps", "Parcours", "D'où viennent"].every((t) => csv.body.includes(t)), `${tag} csv: Ventes holds all its tables`);
const slow = await file("speed");
check(slow.body.includes("Équipe") && slow.body.includes(`En retard : ${on}`), `${tag} csv: Délais holds the team and the late order`);
check((await file("sells")).body.includes("Ce qui se vend") && (await file("stock")).body.includes("Stock et marge"), `${tag} csv: the other two tabs`);
check((await file("nope")).status === 404, `${tag} csv: an unknown tab is refused`);

// ---- a day with nothing on it: sentences, not empty axes
await m.go(`${base}/admin/dashboard?p=custom&from=1990-01-01&to=1990-01-03&tab=sales`);
await m.wait(`!!document.querySelector('[data-empty="received"]')`, 15000);
check((await text(m, '[data-empty="received"]')).includes("Rien d'encaissé") && (await text(m, '[data-empty="requests-orders"]')).includes("Aucune demande") && await m.ev("!document.querySelector('[data-chart]')"), `${tag} empty: a sentence in place of each chart`);
check((await text(m, '[data-stat="received"]')).includes("rien à comparer"), `${tag} empty: no made-up change`);
await m.go(`${base}/admin/dashboard?p=custom&from=1990-01-01&to=1990-01-03&tab=sells`);
await m.wait(`!!document.querySelector('[data-empty="sells"]')`, 15000);
check((await text(m, '[data-empty="sells"]')).includes("Aucun miroir"), `${tag} empty: what sells says so`);

// ---- the busy day: six methods show as the three biggest and one "Autres moyens" with the rest
await m.go(`${base}/admin/dashboard?p=custom&from=${D2}&to=${D2}&tab=sales`);
await m.wait(`!!document.querySelector('[data-tab-panel="sales"]')`, 15000);
check(await m.ev(`[...document.querySelectorAll('[data-method]')].map((e) => e.dataset.method).join()`) === "cmi,cash,transfer,more", `${tag} busy day: three methods and the rest folded`);
check((await text(m, '[data-method="more"]')).includes("Autres moyens") && (await text(m, '[data-method="more"]')).includes("60 MAD"), `${tag} busy day: "Autres moyens" adds up the other three (30 + 20 + 10)`);
check(await m.ev(`document.querySelectorAll('[data-section="sources"] [data-bar]').length`) === 5, `${tag} busy day: seven sources in five rows`);

// ---- each tab fits one screen on the desk, on an empty day, on the busy day and on the whole
// year (whatever else is in the database)
if (w >= 1440) for (const period of ["p=custom&from=1990-01-01&to=1990-01-03", `p=custom&from=${D2}&to=${D2}`, "p=year"]) for (const name of ["sales", "sells", "speed", "stock"]) {
  await m.go(`${base}/admin/dashboard?${period}&tab=${name}`);
  await m.wait(`!!document.querySelector('[data-tab-panel="${name}"]')`, 15000);
  // the demo's note and its banner on every page go with the demo data (another check may have left
  // a demo running in this database): each takes the room down to whatever follows it
  const bottom = await m.ev(`(() => { const room = (e) => e ? (e.nextElementSibling ?? e).getBoundingClientRect().top - e.getBoundingClientRect().top || e.getBoundingClientRect().height : 0;
    const extra = room(document.querySelector('[data-demo-note]')) + room(document.querySelector('[data-demo-banner]'));
    return Math.round(document.querySelector('[data-tab-panel]').getBoundingClientRect().bottom + scrollY - extra); })()`);
  // when it does not fit, say what is tall, and keep a picture (the CI run uploads it)
  const why = bottom <= h ? "" : `: ${await m.ev(`[...document.querySelectorAll('[role=main] :is(h1, [data-figures], [data-dash-tabs], .dash-two, .dash-three, [data-tab-panel] > *, [data-section] > *)')].map((e) => (e.dataset.section || e.dataset.figures != null && 'figures' || e.className || e.tagName).toString().slice(0, 24) + ' ' + Math.round(e.getBoundingClientRect().top + scrollY) + '+' + Math.round(e.getBoundingClientRect().height)).join(', ')`)}`;
  if (why && process.env.RUNNER_TEMP) await m.shot(`${process.env.RUNNER_TEMP}/dashboard-${name}-${period.slice(2, 8)}.png`, { full: true });
  check(bottom <= h, `${tag} tab ${name}, ${period.replace(/^p=/, "")}: fits one screen (ends at ${bottom} of ${h})${why}`);
  // the team table grew with the team (CON-436): six people in view, the others open below
  if (name === "speed") check(await m.ev(`[...document.querySelectorAll('[data-staff-row]')].filter((e) => !e.closest('details')).length <= 6`), `${tag} tab speed, ${period.replace(/^p=/, "")}: at most six people in view`);
}

// ---- broken dates fall back to this month, saying why; chips still work
await m.go(`${base}/admin/dashboard?p=custom&from=${D}&to=1999-01-01`);
await m.wait("!!document.querySelector('[data-period-error]')", 15000);
check((await text(m, "[data-period-error]")).includes("avant la date de début"), `${tag} dashboard: reversed dates are refused`);
await m.click('.chip[href^="/admin/dashboard?p=year"]');
check(await m.wait(`location.search === "?p=year&tab=sales" && document.querySelector('[data-period]')?.dataset.period.endsWith("-01-01/" + document.querySelector('[data-period]').dataset.period.slice(11))`, 10000), `${tag} dashboard: "Cette année" from 1 January`);
await screen(m, "dashboard (year)");
const spill = await m.ev(`[...document.querySelectorAll('.stat-value')].filter((e) => e.getBoundingClientRect().right > e.parentElement.getBoundingClientRect().right + 0.5 || e.scrollWidth > e.clientWidth + 0.5).map((e) => e.textContent)`);
check(spill.length === 0, `${tag} dashboard: every amount fits its tile on one line (${spill.join(", ")})`);
await m.click('.chip[href^="/admin/dashboard?p=week"]');
check(await m.wait(`location.search === "?p=week&tab=sales"`, 10000), `${tag} dashboard: "Cette semaine"`);

// ---- staff: no dashboard, no export
const s = await open(w, h);
await login(s, team.staff);
// Today streams in after the address changes (loading.tsx): the link's absence means nothing until it has
check(await s.wait("!!document.querySelector('[data-today]')", 15000), `${tag} home: staff see Today`);
check(!(await s.ev("!!document.querySelector('[data-dashboard-link]')")), `${tag} home: staff see no dashboard link`);
await s.go(`${base}/admin/dashboard`);
check(await s.wait("location.pathname === '/admin'", 10000) && (await s.ev("location.search")).includes("refuse"), `${tag} staff: the dashboard sends them home`);
const refused = await fetchText(s, `/admin/dashboard/export?tab=sales&p=custom&from=${D}&to=${D}`);
check(!refused.type.startsWith("text/csv") && !refused.body.includes("Encaissé"), `${tag} staff: the export gives nothing`);

await m.close();
await s.close();
process.exit(done());

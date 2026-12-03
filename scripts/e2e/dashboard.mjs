// Phase 8a: the manager's dashboard. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/dashboard.mjs http://localhost:3141 390 844
// A request answered in two hours, quoted, ordered and part paid lands on a day of its own in
// the past; the manager opens the dashboard from the home page, picks that day by typing the
// dates, reads the figures and downloads the CSV. Staff can't open it or its export.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { totp } from "./totp.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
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

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button:not(.link-btn), ${scope} a.btn, ${scope} .chip, ${scope} input:not([type=hidden]), ${scope} select, ${scope} textarea`)})]
    .filter((e) => e.offsetParent).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
// figures group thousands with a narrow no-break space: read them as plain spaces
const text = async (b, sel) => String(await b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`)).replace(/[\u202f\u00a0]/g, " ");
const login = async (b, who) => {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', who.email);
  await b.fill('input[name="password"]', who.password);
  await b.click("[data-login]");
  await b.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await b.fill('input[name="code"]', totp(who.totpSecret));
    await b.click("[data-verify]");
    await b.wait("location.pathname === '/admin'");
  }
};
const fetchText = (b, url) => b.ev(`fetch(${JSON.stringify(url)}, { redirect: "manual" }).then(async (r) => ({ status: r.status, type: r.headers.get("content-type") ?? "", disp: r.headers.get("content-disposition") ?? "", ...(r.type === "opaqueredirect" ? { body: "", bom: false } : await r.arrayBuffer().then((a) => { const u = new Uint8Array(a); return { bom: u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf, body: new TextDecoder().decode(u) }; })) }))`);

// ---- the manager: from home to the dashboard (this month by default)
const m = await open(w, h);
await login(m, team.manager);
// Today streams in after the URL changes (loading.tsx): wait for it
check(await m.wait("!!document.querySelector('[data-dashboard-link]')", 10000), `${tag} home: the manager sees "Tableau de bord"`);
await m.click("[data-dashboard-link]");
check(await m.wait("location.pathname === '/admin/dashboard'", 10000), `${tag} home: the link opens the dashboard`);
check(await m.ev(`document.querySelector('.chip[aria-current="page"]')?.textContent`) === "Ce mois", `${tag} dashboard: this month by default`);
check(await m.ev(`document.querySelectorAll('[data-section]').length`) === 8, `${tag} dashboard: eight sections`);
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
check((await text(m, '[data-stat="quoted"]')).includes("1 devis"), `${tag} money: one quote sent`);
check((await text(m, "[data-by-method]")).includes("Espèces"), `${tag} money: received in cash`);
check((await text(m, '[data-section="funnel"] [data-bar="requests"]')).includes("2"), `${tag} funnel: two requests`);
check((await text(m, '[data-section="funnel"] [data-bar="ordered"]')).includes("100 %"), `${tag} funnel: the quoted request was ordered (100 % from the step before)`);
check((await text(m, '[data-stat="reply"] .stat-value')) === "2 h", `${tag} speed: first reply in 2 h`);
check(await m.ev(`!!document.querySelector('[data-late-order="${on}"]')`), `${tag} speed: the order due that day is late`);
check((await text(m, '[data-dim="shape"]')).includes("Ronde"), `${tag} sells: the round mirror`);
check((await text(m, '[data-dim="option"]')).includes("Anti-buée"), `${tag} sells: with anti-fog`);
check((await text(m, '[data-dim="cities"]')).includes("Oujda"), `${tag} sells: from Oujda`);
check((await text(m, '[data-section="sources"]')).includes("Configurateur"), `${tag} sources: the configurator`);
check(await m.ev(`!!document.querySelector('[data-staff-row="${staffId}"]')`), `${tag} staff: the person who called`);
check(String(await m.ev(`document.querySelector('[data-chart="received"] .col')?.dataset.tip`)).replace(/\s/g, " ") === `${Number(D.slice(8))} ${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][Number(D.slice(5, 7)) - 1]} : 1 000 MAD`.replace(/\s/g, " "), `${tag} chart: the column says its day and amount (${await m.ev(`document.querySelector('[data-chart="received"] .col')?.dataset.tip`)})`);
await m.click('[data-chart="received"] summary');
check((await text(m, '[data-chart="received"] table')).includes("1 000 MAD"), `${tag} chart: "Voir les chiffres" shows the table`);

// ---- the CSV
const csv = await fetchText(m, `/admin/dashboard/export?part=money&p=custom&from=${D}&to=${D}`);
check(csv.status === 200 && csv.type.startsWith("text/csv") && csv.disp.includes(`interya-money-${D}-${D}.csv`), `${tag} csv: a file named for the part and the day`);
check(csv.bom && csv.body.includes("Encaissé;1000;") && csv.body.includes("Devis envoyés;3000;1"), `${tag} csv: semicolons, dirhams, a byte-order mark (${JSON.stringify(csv.body.slice(0, 160))})`);
const all = await fetchText(m, `/admin/dashboard/export?p=custom&from=${D}&to=${D}`);
check(["Argent", "Dans le temps", "Parcours", "Délais", "Ce qui se vend", "D'où viennent", "Équipe", "Stock et marge"].every((t) => all.body.includes(t)), `${tag} csv: "Tout exporter" holds every part`);
check(all.body.includes(`En retard : ${on}`), `${tag} csv: the late order is listed`);
check((await fetchText(m, "/admin/dashboard/export?part=nope")).status === 404, `${tag} csv: an unknown part is refused`);

// ---- broken dates fall back to this month, saying why; chips still work
await m.go(`${base}/admin/dashboard?p=custom&from=${D}&to=1999-01-01`);
check((await text(m, "[data-period-error]")).includes("avant la date de début"), `${tag} dashboard: reversed dates are refused`);
await m.click('.chip[href="/admin/dashboard?p=year"]');
check(await m.wait(`location.search === "?p=year" && document.querySelector('[data-period]')?.dataset.period.endsWith("-01-01/" + document.querySelector('[data-period]').dataset.period.slice(11))`, 10000), `${tag} dashboard: "Cette année" from 1 January`);
await screen(m, "dashboard (year)");
const spill = await m.ev(`[...document.querySelectorAll('.stat-value')].filter((e) => e.getBoundingClientRect().right > e.parentElement.getBoundingClientRect().right + 0.5 || e.scrollWidth > e.clientWidth + 0.5).map((e) => e.textContent)`);
check(spill.length === 0, `${tag} dashboard: every amount fits its tile on one line (${spill.join(", ")})`);
await m.click('.chip[href="/admin/dashboard?p=week"]');
check(await m.wait(`location.search === "?p=week"`, 10000), `${tag} dashboard: "Cette semaine"`);

// ---- staff: no dashboard, no export
const s = await open(w, h);
await login(s, team.staff);
check(!(await s.ev("!!document.querySelector('[data-dashboard-link]')")), `${tag} home: staff see no dashboard link`);
await s.go(`${base}/admin/dashboard`);
check(await s.wait("location.pathname === '/admin'", 10000) && (await s.ev("location.search")).includes("refuse"), `${tag} staff: the dashboard sends them home`);
const refused = await fetchText(s, `/admin/dashboard/export?p=custom&from=${D}&to=${D}`);
check(!refused.type.startsWith("text/csv") && !refused.body.includes("Encaissé"), `${tag} staff: the export gives nothing`);

await m.close();
await s.close();
process.exit(done());

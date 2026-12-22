// Phase 5c: measure visits, showroom appointments and the calendar. Against a local
// build with a local database, as for deliveries.mjs:
//   npm run db:seed-users && node scripts/e2e/visits.mjs http://localhost:3141 390 844
// A request gets a measure visit: booked for tomorrow, moved to today, then done with
// two sizes and a photo of the wall; the quote starts from those sizes. A showroom
// appointment is booked from the client's card, another is missed. The calendar and the
// home page show them; the same person can't be booked twice at once.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
const staffId = (await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password })).data.user.id;
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- a request from the contact page, for a mirror the atelier has to measure
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const name = `Nadia Bensaid ${tail.slice(0, 3)}`;
const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: `+2126${tail}`, lang: "fr", message: "Un grand miroir pour l'entrée et un pour la salle de bain." } }))[0];
const req = ok(await svc.from("requests").select("number, client_id").eq("id", r.id).single());
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());
const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

// the admin body is a div with role=main; kit controls are 44 px on a phone, 36 px from md (32 allows rounding)
const screen = async (b, name, scope = ":is(main, [role=main])") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`(() => { const min = innerWidth < 768 ? 44 : 32; return [...document.querySelectorAll(${JSON.stringify(`${scope} :is(button, a.btn, a[class*=min-h-11], .chip, .cal-item, [data-cal], input:not([type=hidden]), select, textarea)`)})]
    .filter((e) => e.offsetParent).map((e) => (e.type === "checkbox" || e.type === "radio" || e.type === "file") && e.closest("label") ? e.closest("label") : e).filter((e) => e.getBoundingClientRect().height < min).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30)); })()`);
  check(small.length === 0, `${tag} ${name}: every control is tall enough to touch (${small.join(", ")})`);
};
const setValue = (b, sel, v) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
// React-controlled inputs need the native setter, then an input event
const type = (b, sel, v) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set; set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const visitsOf = (b) => b.ev(`[...document.querySelectorAll('[data-visit]')].map((e) => e.dataset.visitKind + ':' + e.dataset.visit)`);

// ---- staff log in and book a measure visit for tomorrow
const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')");
await b.go(`${base}/admin/requests/${req.number}`);
check(await b.ev(`document.querySelector('[data-visits]')?.dataset.visits`) === "0", `${tag} request: no visit yet`);
await b.click("[data-visit-new]");
check(await b.wait(`!!document.querySelector('[data-visit-form="new"]')`), `${tag} request: the booking form opens`);
check(await b.ev(`document.querySelector('[data-visit-pick="measure"]').checked`), `${tag} request: measuring at the client's is the default`);
check(await b.ev(`document.querySelector('[data-visit-day]').value`) === tomorrow, `${tag} request: tomorrow by default`);
await screen(b, "visit form", "[data-visit-form]");
await b.fill("[data-visit-address]", "Rue des Orangers, quartier Lazaret");
await setValue(b, "[data-visit-staff]", staffId);
// 18:00 tomorrow is more than 12 hours away at any hour the test runs: a visit is "due" 12 hours
// ahead, and the default 10:00 already was when the test ran in the evening (CON-316)
await setValue(b, "[data-visit-time]", "18:00");
await b.click("[data-visit-save]");
check(await b.wait(`document.querySelector('[data-visits]')?.dataset.visits === "1"`, 10000), `${tag} request: the visit is booked`);
check(!(await b.ev(`!!document.querySelector('[data-visit-done]')`)), `${tag} request: tomorrow's visit can't be marked done yet`);
const wa = await b.ev(`document.querySelector('[data-visit-wa]')?.href ?? ''`);
check(wa.startsWith("https://wa.me/2126") && decodeURIComponent(wa).includes("Nous passons prendre les mesures") && decodeURIComponent(wa).includes("Orangers"), `${tag} request: WhatsApp has the confirmation ready, with the address`);
check(await b.wait(`[...document.querySelectorAll('[data-event="visit"]')].some((e) => e.innerText.includes('a pris rendez-vous'))`, 5000), `${tag} request: the history notes the booking`);
check(await b.ev(`document.querySelector('[data-reply-state]')?.dataset.replyState`) === "none", `${tag} request: booking isn't a reply by itself`);

// the same person can't be in two places: a showroom slot at the same hour is refused
await b.click("[data-visit-new]");
await b.wait(`!!document.querySelector('[data-visit-form="new"]')`);
await b.click('[data-visit-pick="showroom"]');
check(await b.wait(`!document.querySelector('[data-visit-form] [data-visit-address]')`), `${tag} request: a showroom appointment has no address`);
await setValue(b, "[data-visit-time]", "18:15");
await setValue(b, "[data-visit-staff]", staffId);
await b.click("[data-visit-save]");
check(await b.wait(`(document.querySelector('[data-visit-form] .alert')?.innerText ?? '').includes('déjà un rendez-vous à 18 h 00')`, 10000), `${tag} request: a clash names the other appointment's time`);
await b.click('[data-visit-form] button.btn-quiet');

// ---- moved to today, early: it's due now
await b.click("[data-visit-edit]");
await b.wait(`!!document.querySelector('[data-visit-form="edit"]')`);
await setValue(b, "[data-visit-form] [data-visit-day]", today);
await setValue(b, "[data-visit-form] [data-visit-time]", "00:15");
await b.click("[data-visit-form] [data-visit-save]");
check(await b.wait(`!!document.querySelector('[data-visit-done]')`, 10000), `${tag} request: moved to today, it can be marked done`);
check(await b.wait(`[...document.querySelectorAll('[data-event="visit"]')].some((e) => e.innerText.includes("a changé l'heure"))`, 5000), `${tag} request: the history notes the new time`);

// ---- the visit: two sizes, a note, a photo of the wall
await b.click("[data-visit-done]");
check(await b.wait(`!!document.querySelector('[data-visit-done-panel]')`), `${tag} request: the sizes panel opens`);
await type(b, '[data-size-row="0"] [data-size-label]', "Entrée");
await type(b, '[data-size-row="0"] [data-size-w]', "80");
await type(b, '[data-size-row="0"] [data-size-h]', "120,5");
await b.click("[data-size-add]");
await b.wait(`!!document.querySelector('[data-size-row="1"]')`);
await type(b, '[data-size-row="1"] [data-size-label]', "Salle de bain");
await type(b, '[data-size-row="1"] [data-size-w]', "60");
// a size forgotten: refused, said plainly
await b.click("[data-visit-done-yes]");
check(await b.wait(`(document.querySelector('[data-visit] .alert')?.innerText ?? '').includes('Ligne 2')`, 10000), `${tag} request: a missing height is refused on its line`);
await type(b, '[data-size-row="1"] [data-size-h]', "90");
await type(b, "[data-visit-report]", "Mur en placo, prise à gauche de l'entrée.");
await screen(b, "sizes panel", "[data-visit-done-panel]");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/visit-sizes-${w}.png`, { full: true });
await b.click("[data-visit-done-yes]");
check(await b.wait(`document.querySelector('[data-visit-measures]')?.dataset.visitMeasures === "2"`, 10000), `${tag} request: two sizes are saved`);
const sizes = await b.ev(`document.querySelector('[data-visit-measures]').innerText`);
check(sizes.includes("80 × 120,5 cm") && sizes.includes("60 × 90 cm"), `${tag} request: sizes show in centimetres`);
check(await b.ev(`document.querySelector('[data-visit]').dataset.visit`) === "done", `${tag} request: the visit is done`);
await b.ev(`(async () => {
  const c = document.createElement('canvas'); c.width = 2000; c.height = 1500;
  const g = c.getContext('2d'); g.fillStyle = '#d8d2c6'; g.fillRect(0, 0, 2000, 1500);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'mur.jpg', { type: 'image/jpeg' }));
  const i = document.querySelector('[data-visit-photo-input]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
check(await b.wait(`(() => { const i = document.querySelector('[data-visit-photos] img'); return !!i && i.complete && i.naturalWidth > 0; })()`, 20000), `${tag} request: the photo of the wall shows`);
check(await b.ev(`document.querySelector('[data-quotes]').innerText.includes('mesures prises chez le client')`), `${tag} request: the quote card says it starts from the sizes`);
await screen(b, "request with a visit");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/request-visit-${w}.png`, { full: true });

// a showroom visit the client missed
await b.click("[data-visit-new]");
await b.wait(`!!document.querySelector('[data-visit-form="new"]')`);
await b.click('[data-visit-pick="showroom"]');
await setValue(b, "[data-visit-form] [data-visit-day]", today);
await setValue(b, "[data-visit-form] [data-visit-time]", "00:30");
await b.click("[data-visit-save]");
check(await b.wait(`document.querySelector('[data-visits]')?.dataset.visits === "2"`, 10000), `${tag} request: a showroom appointment too`);
await b.click('[data-visit-kind="showroom"][data-visit="planned"] [data-visit-missed]');
await b.fill("[data-visit-missed-note]", "Pas de réponse au téléphone");
await b.click("[data-visit-missed-yes]");
check(await b.wait(`!!document.querySelector('[data-visit-kind="showroom"][data-visit="missed"]')`, 10000), `${tag} request: the absence is noted`);

// ---- the quote starts from the sizes
await b.click("[data-new-quote]");
check(await b.wait(`location.pathname.startsWith('/admin/quotes/')`, 15000), `${tag} quote: a draft opens`);
const q = ok(await svc.from("quotes").select("id").eq("request_id", r.id).single());
const lines = ok(await svc.from("quote_lines").select("label, detail, unit_c").eq("quote_id", q.id).order("position"));
check(lines.length === 2 && lines[0].label === "Miroir sur mesure, entrée" && lines[0].detail.includes("80 × 120,5 cm") && lines.every((l) => l.unit_c === 0),
  `${tag} quote: one line per size, prices to set (${JSON.stringify(lines.map((l) => l.label))})`);

// ---- a showroom appointment from the client's card, tomorrow
await b.go(`${base}/admin/clients/${req.client_id}`);
check(await b.ev(`document.querySelectorAll('[data-visit]').length`) === 2, `${tag} client: the request's visits show on the card`);
await b.click("[data-visit-new]");
await b.wait(`!!document.querySelector('[data-visit-form="new"]')`);
check(!(await b.ev(`!!document.querySelector('[data-visit-pick]')`)), `${tag} client: from the card, only the showroom (measures go with a request)`);
await setValue(b, "[data-visit-form] [data-visit-time]", "15:00");
await setValue(b, "[data-visit-form] [data-visit-staff]", staffId);
await b.click("[data-visit-save]");
check(await b.wait(`document.querySelectorAll('[data-visit-kind="showroom"][data-visit="planned"]').length === 1`, 10000), `${tag} client: the showroom appointment is booked`);
await screen(b, "client card");

// ---- the calendar: today's visit done, tomorrow's appointment, a filter by person
await b.go(`${base}/admin/calendar${new Date(`${tomorrow}T00:00:00Z`).getUTCDay() === 1 ? `?semaine=${today}` : ""}`);
check(await b.ev(`document.querySelector('[data-day="${today}"]')?.getAttribute('aria-current')`) === "date", `${tag} calendar: today is marked`);
const todayItems = await b.ev(`[...document.querySelectorAll('[data-day="${today}"] [data-cal]')].filter((e) => e.innerText.includes(${JSON.stringify(name)})).map((e) => e.dataset.cal + (e.dataset.calDone ? ':done' : ''))`);
check(todayItems.includes("measure:done") && todayItems.includes("showroom:done"), `${tag} calendar: today's visit and the missed appointment, both past (${todayItems})`);
await screen(b, "calendar");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/calendar-${w}.png`, { full: true });
// on a Sunday tomorrow is next week's Monday
const nextWeek = new Date(`${tomorrow}T00:00:00Z`).getUTCDay() === 1;
if (nextWeek) await b.click("[data-week-next]");
check(await b.wait(`[...document.querySelectorAll('[data-day="${tomorrow}"] [data-cal="showroom"]')].some((e) => e.innerText.includes(${JSON.stringify(name)}) && e.innerText.includes('15 h 00'))`, 8000), `${tag} calendar: tomorrow's showroom appointment at 15 h 00`);
await b.click(`[data-people-chips] a[href*="qui=${staffId}"]`);
check(await b.wait(`location.search.includes('qui=${staffId}')`, 8000) && await b.wait(`![...document.querySelectorAll('[data-cal]')].some((e) => e.dataset.cal === "showroom" && e.innerText.includes(${JSON.stringify(name)}) && e.innerText.includes('00 h 30'))`, 8000), `${tag} calendar: one person's week hides what isn't theirs`);
// the week before loads on the server: slow on the runner (CON-281). Press again only if the week never changed.
// On a Sunday the page shows next week: one step back is this week, which has no such link, so go one more.
if (nextWeek) { const at = await b.ev("location.search"); await b.click("[data-week-prev]"); await b.wait(`location.search !== ${JSON.stringify(at)} && !document.querySelector('[data-week-now]')`, 20000); }
const away = await b.ev("location.search");
await b.click("[data-week-prev]");
if (!(await b.wait(`!!document.querySelector('[data-week-now]')`, 20000)) && (await b.ev("location.search")) === away) await b.click("[data-week-prev]");
check(await b.wait(`!!document.querySelector('[data-week-now]')`, 20000), `${tag} calendar: a "this week" link once away from it`);
await b.click("[data-week-now]");
check(await b.wait(`!document.querySelector('[data-week-now]')`, 8000), `${tag} calendar: back to this week`);

// ---- the home page
await b.go(`${base}/admin`);
check(await b.ev(`[...document.querySelectorAll('[data-today-visit="measure"]')].some((e) => e.innerText.includes(${JSON.stringify(name)}))`), `${tag} home: today's measure visit is listed`);
check(await b.ev(`document.querySelector('nav[data-nav] [aria-current="page"]')?.getAttribute('href')`) === "/admin", `${tag} home: "Aujourd'hui" is current`);
await b.click("[data-to-calendar]");
check(await b.wait(`location.pathname === "/admin/calendar"`, 8000), `${tag} home: "Agenda de la semaine" opens the calendar`);
check(await b.ev(`(() => { const s = document.querySelector('nav[data-nav="side"]'); return !s || s.querySelector('[aria-current="page"]')?.getAttribute('href') === "/admin/calendar"; })()`), `${tag} calendar: "Agenda" is current in the menu`);

// ---- cancel tomorrow's appointment from the card
await b.go(`${base}/admin/clients/${req.client_id}`);
await b.click('[data-visit-kind="showroom"][data-visit="planned"] [data-visit-cancel]');
await b.click("[data-visit-cancel-yes]");
check(await b.wait(`!document.querySelector('[data-visit-kind="showroom"][data-visit="planned"]')`, 10000), `${tag} client: the appointment is cancelled`);
check(JSON.stringify(await visitsOf(b)).includes("measure:done"), `${tag} client: the done visit stays`);

// ---- the agenda: jump to a week by date, then book a visit there for any client (CON-73)
const later = new Date(Date.parse(`${today}T00:00:00Z`) + 15 * 86_400_000);
const laterMonday = new Date(later.getTime() - ((later.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
const laterDay = new Date(Date.parse(`${laterMonday}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
await b.go(`${base}/admin/calendar`);
await setValue(b, "#cal-jump", later.toISOString().slice(0, 10));
await b.click("[data-week-jump] button");
check(await b.wait(`document.querySelector('[data-week]')?.dataset.week === ${JSON.stringify(laterMonday)}`, 8000), `${tag} agenda: a date opens its week (${laterMonday})`);
await b.click("[data-visit-add]");
check(await b.wait(`location.pathname === "/admin/calendar/nouveau" && !!document.querySelector('[data-client-search]')`, 20000), `${tag} agenda: "Ajouter un rendez-vous" asks for the client`);
await screen(b, "new visit search");
await setValue(b, "[data-client-search] input[name=q]", name);
await b.click("[data-client-search] button");
check(await b.wait(`!!document.querySelector('[data-client-pick="${req.client_id}"]')`, 8000), `${tag} agenda: the client is found by name`);
await b.click(`[data-client-pick="${req.client_id}"]`);
check(await b.wait(`!!document.querySelector('[data-visit-form="new"] [data-visit-pick="measure"]')`, 8000), `${tag} agenda: both kinds can be booked from the agenda`);
check(await b.ev(`document.querySelector('[data-visit-day]').value`) === laterMonday, `${tag} agenda: the form starts on the week being looked at`);
await b.click('[data-visit-pick="measure"]');
await b.wait(`!!document.querySelector('[data-visit-address]')`, 4000);
await screen(b, "new visit form");
await setValue(b, "[data-visit-day]", laterDay);
await setValue(b, "[data-visit-time]", "11:00");
await setValue(b, "[data-visit-address]", "12 rue des Orangers");
await b.click("[data-visit-save]");
check(await b.wait(`location.pathname === "/admin/calendar" && [...document.querySelectorAll('[data-day="${laterDay}"] [data-cal="measure"]')].some((e) => e.innerText.includes(${JSON.stringify(name)}) && e.innerText.includes('11 h 00'))`, 10000), `${tag} agenda: the new visit shows on its day`);

check(b.errors.length === 0, `${tag} admin: no script errors (${b.errors.join(" | ")})`);
b.close();
process.exit(done() ? 1 : 0);

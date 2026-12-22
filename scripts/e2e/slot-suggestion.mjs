// CON-409: the next free atelier slot, suggested from the orders in production. The slot card on
// Réglages boutique says "Suggéré : semaine du …" from the board's "À lancer" and "En fabrication"
// orders; the week matches the rule worked out again here from the database; nothing reaches the site
// until "Utiliser cette semaine" is tapped; then the site shows that week. fr and en. The shop
// settings are put back as they were at the end. Reads the board, writes no order.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/slot-suggestion.mjs http://localhost:3112 390 844
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const shot = (b, name) => (shots ? b.shot(`${shots}/slot-suggestion-${name}-${w}.png`) : null);

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const before = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data;
const PRODUCT = "miroir-organique-laiton"; // made to order in the seed

// The rule of lib/shop/slotSuggestion.ts, restated from its comment so a drift between the two shows.
const DAY = 86_400_000;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const monday = (d) => { const ms = Date.parse(`${d}T00:00:00Z`); return Number.isFinite(ms) ? new Date(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10) : null; };
const plus = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const thisMonday = monday(today);
const readBoard = async () => ok(await svc.from("production_board").select("status, due_on, created_at").in("status", ["confirmed", "in_production"]));
const ruleFor = (rows) => {
  const ends = rows.map((r) => monday(r.due_on ?? plus(r.created_at.slice(0, 10), 10))).filter(Boolean).map((m) => (m < thisMonday ? thisMonday : m)).sort().reverse();
  const byDates = ends[2] ? plus(ends[2], 7) : thisMonday;
  const byBenches = plus(thisMonday, 7 * Math.floor(ends.length / 3));
  return byDates > byBenches ? byDates : byBenches;
};

const login = async (who) => {
  const s = await open(w, h);
  await s.go(`${base}/admin/login`);
  await s.fill('input[name="email"]', who.email);
  await s.fill('input[name="password"]', who.password);
  await s.click("[data-login]");
  await s.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await s.fill('input[name="code"]', await freshCode(who.totpSecret));
    await s.click("[data-verify]");
    await s.wait("location.pathname === '/admin'");
  }
  return s;
};
const text = (b, sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);

try {
  // start from nothing set, so the suggestion is not the week already shown
  ok(await svc.from("shop_settings").update({ data: { ...before, slot: { week: "", setAt: "" } } }).eq("id", 1).select("id"));

  const m = await login(team.manager);
  await m.ev("document.cookie = 'adm-lang=fr; path=/', true");
  await m.go(`${base}/admin/boutique`);
  // a write through the service key leaves the site's cached settings as they were: save once to refresh them
  await m.wait("!!document.querySelector('[data-shop-save]')");
  await m.click("[data-shop-save]");
  await m.wait("/Enregistré/.test(document.body.innerText)", 10000);
  // the local database is shared: other sessions may add orders while this runs, so the page is read
  // between two reads of the board that agree
  let rows = [];
  for (let n = 0; n < 4; n++) {
    const first = await readBoard();
    await m.go(`${base}/admin/boutique`);
    await m.wait("!!document.querySelector('[data-slot-suggestion]')");
    rows = await readBoard();
    if (rows.length === first.length) break;
  }
  const expected = ruleFor(rows);
  check(await m.ev("!!document.querySelector('[data-slot-suggestion]')"), `${tag} admin: the slot card shows a suggestion`);
  const fr = await text(m, "[data-slot-suggestion]");
  check(/Suggéré : (cette semaine|semaine du \d{1,2} \S+( \d{4})?)/.test(fr ?? ""), `${tag} fr: "${fr?.split("\n")[0]}"`);
  check(new RegExp(`D’après ${rows.length} commandes? à lancer|Aucune commande à lancer`).test(fr ?? ""), `${tag} fr: counts the ${rows.length} orders to make`);
  const week = await m.ev("document.querySelector('[data-slot-use]')?.dataset.week ?? null");
  check(week === expected, `${tag} the suggested week is the rule's (${week} vs ${expected}, from ${rows.length} orders)`);
  check(await text(m, "[data-slot-status]").then((s) => /Rien n’est affiché/.test(s ?? "")), `${tag} nothing is on the site before the owner says yes`);
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} admin: no sideways scroll`);
  if (w < 600) {
    const hgt = await m.ev("document.querySelector('[data-slot-use]').getBoundingClientRect().height");
    check(hgt >= 44, `${tag} admin: "Utiliser cette semaine" is ${hgt}px tall`);
  }
  await m.ev("document.querySelector('[data-slot-suggestion]').scrollIntoView({ block: 'center' })");
  await shot(m, "admin-fr");

  const b = await open(w, h);
  await b.go(`${base}/fr/produit/${PRODUCT}`);
  await b.wait("document.readyState === 'complete'");
  check(await b.ev("!document.querySelector('[data-next-slot]')"), `${tag} product: nothing shown from a suggestion alone`);

  // one tap uses it
  await m.click("[data-slot-use]");
  check(await m.wait("/Enregistré/.test(document.querySelector('[data-slot-form]').innerText)", 10000), `${tag} admin: "Utiliser cette semaine" saves`);
  const saved = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data.slot;
  check(saved?.week === week, `${tag} the saved week is the one tapped (${saved?.week})`);
  check(await m.wait("/Sur le site/.test(document.querySelector('[data-slot-status]').innerText)", 8000), `${tag} admin: says the site shows it`);
  await b.go(`${base}/fr/produit/${PRODUCT}`);
  await b.wait("document.readyState === 'complete'");
  const line = await b.ev("document.querySelector('[data-next-slot]')?.textContent ?? null");
  check(/^Prochain départ en fabrication : (cette semaine|semaine du .+)\.$/.test(line ?? ""), `${tag} product: "${line}"`);

  // English
  await m.ev("document.cookie = 'adm-lang=en; path=/', true");
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-slot-suggestion]')");
  const en = await text(m, "[data-slot-suggestion]");
  check(/Suggested: (this week|week of \d{1,2} \S+( \d{4})?)/.test(en ?? "") && /(From \d+ orders?|No order) /.test(en ?? "") && /already the week shown|Use this week/.test(en ?? ""), `${tag} en: "${en?.replace(/\n/g, " / ")}"`);
  await m.ev("document.querySelector('[data-slot-suggestion]').scrollIntoView({ block: 'center' })");
  await shot(m, "admin-en");
  await m.ev("document.cookie = 'adm-lang=fr; path=/', true");
  b.close();
  m.close();
} finally {
  // back as it was, and the site's cached settings with it
  await svc.from("shop_settings").update({ data: before }).eq("id", 1);
  const m = await login(team.manager);
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-shop-save]')");
  await m.click("[data-shop-save]");
  await m.wait("/Enregistré|Saved/.test(document.body.innerText)", 10000);
  m.close();
}
process.exit(done() ? 1 : 0);

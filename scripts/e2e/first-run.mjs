// CON-314: a main list page with nothing in it yet says what it is for, offers the first thing to
// do, and opens its help article. Against a local build with a local database:
//   npm run e2e:first-run   (or: npm run db:seed-users && node scripts/e2e/first-run.mjs http://localhost:3112 1440 900)
// The script asks the local database which pages are empty. An empty page must show the panel: a
// heading, a sentence, "Comment faire" and, for the manager, the main button; every control big
// enough to tap and no sideways scroll. A page with rows must not show it. "Comment faire" opens
// the article in the help panel. The artisan, who cannot do the first thing on Production or
// Materials, reads the sentence without the button. On a fresh database (CI's, before the other
// browser tests add rows) most pages are empty; on a busy one most are not, and both are checked.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const shots = process.env.SHOTS ?? "/tmp";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

// the local database only, and only read here
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("first-run e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const rows = async (table) => {
  const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
  if (error) throw new Error(`${table}: ${error.message}`);
  return count;
};

/**
 * Each page, its help article, and the tables that must all be empty for it to have nothing at all.
 * `full` is the table whose rows always make the page show its list (some pages count only open
 * rows, so not every page has one).
 */
const PAGES = [
  { path: "/admin/requests", help: "demande-du-site", empty: ["requests", "orders", "reviews", "aftersales_cases"], full: "requests" },
  { path: "/admin/quotes", help: "demande-du-site", empty: ["quotes"], full: "quotes" },
  { path: "/admin/orders", help: "devis-accepte", empty: ["orders"], full: "orders" },
  { path: "/admin/production", help: "fabriquer", empty: ["orders"] },
  { path: "/admin/deliveries", help: "livrer", empty: ["deliveries"] },
  { path: "/admin/calendar", help: "demande-du-site", empty: ["deliveries", "appointments"] },
  { path: "/admin/clients", help: "client-au-telephone", empty: ["clients"], full: "clients" },
  { path: "/admin/stock", help: "stock", empty: ["materials"] },
  { path: "/admin/stock/commandes", help: "stock", empty: ["purchase_orders"], full: "purchase_orders" },
  { path: "/admin/stock/suppliers", help: "stock", empty: ["suppliers"] },
  { path: "/admin/invoices", help: "facturer", empty: ["invoices"], full: "invoices" },
  { path: "/admin/sav", help: "sav", empty: ["aftersales_cases"], full: "aftersales_cases" },
  { path: "/admin/reviews", help: "avis", empty: ["reviews"], full: "reviews" },
  { path: "/admin/produits", help: "nouveau-produit", empty: ["products"], full: "products" },
  { path: "/admin/boutique/promotions", help: "promotion", empty: ["promotions"], full: "promotions" },
];
const counts = Object.fromEntries(await Promise.all([...new Set(PAGES.flatMap((p) => [...p.empty, p.full ?? p.empty[0]]))].map(async (t) => [t, await rows(t)])));
const isEmpty = (p) => p.empty.every((t) => counts[t] === 0);

async function signIn(who) {
  const m = await open(w, h);
  await m.go(`${base}/admin/login`);
  await m.fill('input[name="email"]', who.email);
  await m.fill('input[name="password"]', who.password);
  await m.click("[data-login]");
  await m.wait("!location.pathname.startsWith('/admin/login')");
  // the two-step code is asked on the first page that needs it, not always right after the password
  await m.go(`${base}/admin/orders`);
  await m.wait("!!document.querySelector('input[name=code], [data-help-button]')", 15000);
  if (await m.ev("!!document.querySelector('input[name=code]')")) {
    await m.fill('input[name="code"]', await freshCode(who.totpSecret));
    await m.click("[data-verify]");
    await m.wait("!location.pathname.startsWith('/admin/mfa')", 15000);
  }
  return m;
}

const panel = (id) => `document.querySelector('[data-first-run=${JSON.stringify(id)}]')`;
const settled = (p) => `!!${panel(p.help)} || !!document.querySelector('main table, main ul, main [data-view-empty], main ol')`;

/** what the panel shows, measured in the page */
const look = (p) => `(() => {
  const s = ${panel(p.help)};
  if (!s || !s.checkVisibility()) return null;
  const tap = innerWidth < 768 ? 44 : 32;
  const controls = [...s.querySelectorAll("a, button")].filter((e) => e.checkVisibility());
  return {
    heading: s.querySelector("h2")?.textContent.trim() ?? "",
    line: s.querySelector("p")?.textContent.trim() ?? "",
    help: s.querySelector("[data-first-help]")?.getAttribute("href") ?? "",
    action: controls.filter((e) => !e.matches("[data-first-help]")).map((e) => e.textContent.trim()),
    small: controls.filter((e) => e.getBoundingClientRect().height < tap).map((e) => e.textContent.trim() + " " + Math.round(e.getBoundingClientRect().height) + "px"),
    sideways: document.documentElement.scrollWidth > innerWidth,
  };
})()`;

let emptySeen = 0;
const m = await signIn(team.manager);
try {
  for (const p of PAGES) {
    await m.go(`${base}${p.path}`);
    await m.wait(settled(p), 15000);
    const got = await m.ev(look(p));
    if (isEmpty(p)) {
      emptySeen++;
      check(got !== null, `${tag} ${p.path} with nothing in it says what it is for`);
      if (!got) continue;
      check(got.heading.length > 0 && got.line.length > 20, `${tag} ${p.path}: a heading and one sentence ("${got.heading}")`);
      check(got.help === `/admin/aide/${p.help}`, `${tag} ${p.path}: "Comment faire" leads to the article ${p.help} (${got.help})`);
      check(got.action.length === 1, `${tag} ${p.path}: one main button for the manager (${got.action.join(", ")})`);
      check(got.small.length === 0, `${tag} ${p.path}: every control is big enough to tap (${got.small.join(", ")})`);
      check(!got.sideways, `${tag} ${p.path}: no sideways scroll`);
      await m.shot(`${shots}/con-314${p.path.replaceAll("/", "-")}-${w}.png`);
    } else if (p.full && counts[p.full] > 0) {
      check(got === null, `${tag} ${p.path} with rows shows its list, not the first-run panel`);
    }
  }

  // "Comment faire" opens the article in the help panel, beside the page on a desk
  const first = PAGES.find(isEmpty);
  if (first) {
    await m.go(`${base}${first.path}`);
    await m.wait(`!!${panel(first.help)}`, 15000);
    await m.click(`[data-first-help=${JSON.stringify(first.help)}]`);
    check(await m.wait(`!!document.querySelector('[data-help-panel]')?.checkVisibility() && !!document.querySelector('[data-help-panel] [data-help-article=${JSON.stringify(first.help)}]')`, 8000),
      `${tag} "Comment faire" on ${first.path} opens ${first.help} in the help panel`);
    check(await m.ev(`location.pathname === ${JSON.stringify(first.path)}`), `${tag} and the page stays where it was`);
  }
} finally {
  m.close();
}

// the artisan cannot open the orders or add materials: the sentence, no button
const a = await signIn(team.artisan);
try {
  for (const p of PAGES.filter((x) => ["/admin/production", "/admin/stock"].includes(x.path) && isEmpty(x))) {
    await a.go(`${base}${p.path}`);
    await a.wait(settled(p), 15000);
    const got = await a.ev(look(p));
    check(got !== null && got.line.length > 20, `${tag} the artisan on ${p.path} reads what it is for`);
    check(got !== null && got.action.length === 0, `${tag} with no button they could not use (${got?.action.join(", ")})`);
  }
} finally {
  a.close();
}

console.log(`${tag}: ${emptySeen} of ${PAGES.length} pages were empty in this database`);
process.exit(done() ? 1 : 0);

// Demo data: the manager loads a week of made-up work from Réglages › Démo, sees it across
// the panel, then removes it by typing SUPPRIMER. Staff never reach the page.
// Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/demo.mjs http://localhost:3141 390 844
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const count = async (table, col, v) => (await svc.from(table).select("id", { count: "exact", head: true }).eq(col, v)).count;

const screen = async (b, name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  // on a phone a too-wide element widens the layout itself and the page is shrunk to fit,
  // so scrollWidth and innerWidth grow together: compare with the screen instead
  const vw = await b.ev("innerWidth");
  check(vw <= w, `${tag} ${name}: page as wide as the screen (${vw}px)`);
  // a tick box or a radio is tapped through its label (checkLook), so the label is what is measured;
  // a text field through its whole box (.astryx-text-input: a tap on its edge focuses it), as
  // admin-nav.mjs, saved-views.mjs and overflow-admin.mjs measure it
  const small = await b.ev(`[...document.querySelectorAll(':is(main, [role=main]) :is(button, a.btn, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), label:has(> input:is([type=checkbox], [type=radio])))')]
    .filter((e) => e.offsetParent && (e.closest('.astryx-text-input') ?? e).getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => (e.textContent || e.id || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is big enough (${small.join(", ")})`);
};
// the admin's page area is the frame's [role=main], not a <main> element (since CON-76)
const area = (sel) => (sel === "main" ? ":is(main, [role=main])" : sel);
const text = (b, sel) => b.ev(`document.querySelector(${JSON.stringify(area(sel))})?.innerText ?? ''`);
const login = async (b, who) => {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', who.email);
  await b.fill('input[name="password"]', who.password);
  await b.click("[data-login]");
  await b.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await b.fill('input[name="code"]', await freshCode(who.totpSecret));
    await b.click("[data-verify]");
    await b.wait("location.pathname === '/admin'");
  }
};

const m = await open(w, h);
await login(m, team.owner);
await m.go(`${base}/admin/settings/demo`);

// a run that stopped half-way leaves the demo loaded: start from empty
if ((await m.ev("document.querySelector('[data-demo]')?.dataset.demo")) === "loaded") {
  await m.fill("[data-demo-confirm]", "SUPPRIMER");
  await m.click("[data-demo-purge]");
  await m.wait("document.querySelector('[data-demo]')?.dataset.demo === 'empty'", 30000);
  await m.go(`${base}/admin/settings/demo`);
}
check((await m.ev("document.querySelector('[data-demo]')?.dataset.demo")) === "empty", `${tag} demo: starts empty`);
await screen(m, "demo, empty");

// ---- load, ending in 3 days (CON-310 step 5)
check(await m.ev("document.querySelector('[data-demo-end=tonight]')?.checked"), `${tag} load: it ends tonight unless told otherwise`);
await m.click("[data-demo-end=days3]");
await m.click("[data-demo-load]");
check(await m.wait("/Démo chargée/.test(document.querySelector(':is(main, [role=main])')?.innerText ?? '')", 120000), `${tag} load: the panel says it is loaded`);
const said = await text(m, "main");
const numbers = said.match(/C-\d{4}-\d+/g) ?? [];
check(numbers.length === 4, `${tag} load: four orders named (${numbers.join(", ")})`);
await m.go(`${base}/admin/settings/demo`);
check((await m.ev("document.querySelector('[data-demo]')?.dataset.demo")) === "loaded", `${tag} load: the page shows it loaded`);
check(/9 clients, 4 commandes, 12 matériaux, 2 fournisseurs/.test(await text(m, "[data-demo]")), `${tag} load: the counts are right`);
const endsAt = await m.ev("document.querySelector('[data-demo-ends]')?.textContent ?? ''");
check(/^Elle s'efface toute seule le \d{2}\/\d{2}\/\d{4} 23:00\.$/.test(endsAt), `${tag} load: it says when it deletes itself ("${endsAt}")`);
// the end moves to tomorrow evening
await m.click("[data-demo-end=tomorrow]");
await m.click("[data-demo-move]");
check(await m.wait("/La démo s'efface toute seule le/.test(document.querySelector(':is(main, [role=main])')?.innerText ?? '')", 15000), `${tag} load: the end can be moved`);
await m.go(`${base}/admin/settings/demo`);
check((await m.ev("document.querySelector('[data-demo-ends]')?.textContent ?? ''")) !== endsAt, `${tag} load: and the page shows the new end`);
await screen(m, "demo, loaded");

// the work shows across the panel
await m.go(`${base}/admin/requests`);
// the two still waiting for an answer arrived today, so they lead the open list
const open1 = await text(m, "main");
check(open1.includes("Café Riad Andalous") && open1.includes("Leïla Amrani"), `${tag} requests: new demo requests listed`);
await m.go(`${base}/admin/orders/${numbers[0]}`);
check(/livr/i.test(await text(m, "main")), `${tag} order ${numbers[0]}: delivered`);
await m.go(`${base}/admin/stock`);
check((await text(m, "main")).includes("Profilé laiton brossé"), `${tag} stock: demo materials listed`);
await screen(m, "stock with demo");
await m.go(`${base}/admin/orders`);
await screen(m, "orders with demo");
await m.go(`${base}/admin`);
check((await text(m, "main")).length > 0, `${tag} home: renders with the demo in`);
check(/^Démo en cours : les données d'exemple s'effacent toutes seules le /.test(await m.ev("document.querySelector('[data-demo-banner]')?.innerText ?? ''")), `${tag} every page says a demo is running, and when it goes`);
await screen(m, "home with demo");

// ---- staff never reach the demo page
const s = await open(w, h);
await login(s, team.staff);
await s.go(`${base}/admin/settings/demo`);
check(!(await s.ev("!!document.querySelector('[data-demo]')")), `${tag} staff: no demo page`);
await s.go(`${base}/admin`);
check(await s.wait("!!document.querySelector('[data-demo-banner]')", 15000), `${tag} staff: see the demo banner too`);
check(!(await s.ev("!!document.querySelector('[data-demo-banner] a')")), `${tag} staff: without the link to manage it`);
await s.close();

// ---- remove: nothing goes until SUPPRIMER is typed
await m.go(`${base}/admin/settings/demo`);
check(await m.ev("document.querySelector('[data-demo-purge]').disabled"), `${tag} remove: button off before typing`);
await m.fill("[data-demo-confirm]", "supprim");
check(await m.ev("document.querySelector('[data-demo-purge]').disabled"), `${tag} remove: still off on a partial word`);
await m.fill("[data-demo-confirm]", "supprimer");
check(!(await m.ev("document.querySelector('[data-demo-purge]').disabled")), `${tag} remove: on once SUPPRIMER is typed (any case)`);
await m.click("[data-demo-purge]");
check(await m.wait("/Démo supprimée : 9 clients, 4 commandes, 12 matériaux, 2 fournisseurs/.test(document.querySelector(':is(main, [role=main])')?.innerText ?? '')", 30000), `${tag} remove: the panel says what went`);
await m.go(`${base}/admin/settings/demo`);
check((await m.ev("document.querySelector('[data-demo]')?.dataset.demo")) === "empty", `${tag} remove: the page is empty again`);
for (const n of numbers) check((await count("orders", "number", n)) === 0, `${tag} remove: ${n} is gone`);
check((await count("clients", "demo", true)) === 0, `${tag} remove: no demo client left`);
await m.go(`${base}/admin`);
check(!(await m.ev("!!document.querySelector('[data-demo-banner]')")), `${tag} remove: the banner is gone`);

await m.close();
process.exit(done());

// Demo data: the manager loads a week of made-up work from Réglages › Démo, sees it across
// the panel, then removes it by typing SUPPRIMER. Staff never reach the page.
// Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/demo.mjs http://localhost:3141 390 844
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
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const count = async (table, col, v) => (await svc.from(table).select("id", { count: "exact", head: true }).eq(col, v)).count;

const screen = async (b, name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  // on a phone a too-wide element widens the layout itself and the page is shrunk to fit,
  // so scrollWidth and innerWidth grow together: compare with the screen instead
  const vw = await b.ev("innerWidth");
  check(vw <= w, `${tag} ${name}: page as wide as the screen (${vw}px)`);
  const small = await b.ev(`[...document.querySelectorAll(':is(main, [role=main]) button, :is(main, [role=main]) a.btn, :is(main, [role=main]) input:not([type=hidden])')]
    .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.id || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const text = (b, sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`);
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

// ---- load
await m.click("[data-demo-load]");
check(await m.wait("/Démo chargée/.test(document.querySelector('main')?.innerText ?? '')", 120000), `${tag} load: the panel says it is loaded`);
const said = await text(m, "main");
const numbers = said.match(/C-\d{4}-\d+/g) ?? [];
check(numbers.length === 4, `${tag} load: four orders named (${numbers.join(", ")})`);
await m.go(`${base}/admin/settings/demo`);
check((await m.ev("document.querySelector('[data-demo]')?.dataset.demo")) === "loaded", `${tag} load: the page shows it loaded`);
check(/9 clients, 4 commandes, 12 matériaux, 2 fournisseurs/.test(await text(m, "[data-demo]")), `${tag} load: the counts are right`);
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
await screen(m, "home with demo");

// ---- staff never reach the demo page
const s = await open(w, h);
await login(s, team.staff);
await s.go(`${base}/admin/settings/demo`);
check(!(await s.ev("!!document.querySelector('[data-demo]')")), `${tag} staff: no demo page`);
await s.close();

// ---- remove: nothing goes until SUPPRIMER is typed
await m.go(`${base}/admin/settings/demo`);
check(await m.ev("document.querySelector('[data-demo-purge]').disabled"), `${tag} remove: button off before typing`);
await m.fill("[data-demo-confirm]", "supprim");
check(await m.ev("document.querySelector('[data-demo-purge]').disabled"), `${tag} remove: still off on a partial word`);
await m.fill("[data-demo-confirm]", "supprimer");
check(!(await m.ev("document.querySelector('[data-demo-purge]').disabled")), `${tag} remove: on once SUPPRIMER is typed (any case)`);
await m.click("[data-demo-purge]");
check(await m.wait("/Démo supprimée : 9 clients, 4 commandes, 12 matériaux, 2 fournisseurs/.test(document.querySelector('main')?.innerText ?? '')", 30000), `${tag} remove: the panel says what went`);
await m.go(`${base}/admin/settings/demo`);
check((await m.ev("document.querySelector('[data-demo]')?.dataset.demo")) === "empty", `${tag} remove: the page is empty again`);
for (const n of numbers) check((await count("orders", "number", n)) === 0, `${tag} remove: ${n} is gone`);
check((await count("clients", "demo", true)) === 0, `${tag} remove: no demo client left`);

await m.close();
process.exit(done());

// CON-90: saved views. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/saved-views.mjs http://localhost:3190 390 844
// A staff member filters the clients list, saves it under a name, finds it under Clients in the
// sidebar (the drawer on a phone) after a reload, opens it from there, renames it and shares it.
// The manager then sees the shared view and can open it but not change it. The owner deletes it.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const name = `À relancer cette semaine ${run}`;
const renamed = `Cartes par nom, clients à rappeler ${run}`;
const row = async () => (await svc.from("admin_views").select("id, name, shared, query, page").eq("name", name).maybeSingle()).data
  ?? (await svc.from("admin_views").select("id, name, shared, query, page").eq("name", renamed).maybeSingle()).data;

const SIDE = phone ? "dialog[open]" : 'nav[data-nav="side"]';
/** on a phone the sidebar is the drawer behind "Plus" */
async function sidebar(b) {
  if (!phone) return;
  if (await b.ev("!!document.querySelector('dialog[open] nav')")) return;
  await b.click("[data-nav-more]");
  await b.wait("!!document.querySelector('dialog[open] nav')", 4000);
  await sleep(300);
}
const entry = (n) => `[...document.querySelectorAll('${SIDE} a')].find((a) => a.textContent.trim().startsWith(${JSON.stringify(n)}))`;
// only the open menu's items: every row's closed menu stays in the page too
const menuItem = (label) => `[...document.querySelectorAll('[role=menuitem]')].find((e) => e.checkVisibility() && e.textContent.includes(${JSON.stringify(label)}))`;
async function pick(b, n, label) {
  await sidebar(b);
  await b.click(`button[aria-label="Actions de la vue ${n}"]`);
  check(await b.wait(`!!${menuItem(label)}`, 4000), `${tag}: the view's menu offers "${label}"`);
  await b.ev(`${menuItem(label)}.click()`);
  await sleep(400);
}
const roomy = async (b, where) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  if (!phone) return;
  const small = await b.ev(`[...document.querySelectorAll('[data-view-bar] button, [data-view-name-dialog] button, [data-view-name-dialog] input, dialog[open] a[href^="/admin/clients?"]')]
    .filter((e) => e.offsetParent)
    // an Astryx field is tapped on its whole box, not the bare <input> inside it
    .filter((e) => (e.closest('.astryx-text-input') ?? e).getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px tall (${small.join(", ")})`);
};

// ---- staff: filter, save, find it again
const s = await open(w, h);
await loginAs(s, base, team.staff);
await s.go(`${base}/admin/clients`);
check(await s.wait("!!document.querySelector('[data-view-bar]')"), `${tag}: the clients list has its view bar`);
check(!(await s.ev("!!document.querySelector('[data-view-save]')")), `${tag}: nothing to save on the plain default list`);
await s.go(`${base}/admin/clients?view=cards&sort=name`);
check(await s.wait("!!document.querySelector('[data-view-save]')"), `${tag}: a changed view offers "Enregistrer la vue"`);
await roomy(s, "view bar");
await s.click("[data-view-save]");
check(await s.wait("!!document.querySelector('[data-view-name-dialog] input')", 4000), `${tag}: saving asks for a name`);
check(await s.ev("document.activeElement === document.querySelector('[data-view-name-dialog] input')"), `${tag}: the name field has the focus`);
check(await s.ev("document.querySelector('[data-view-name-submit]').disabled"), `${tag}: no saving without a name`);
await s.fill("[data-view-name-dialog] input", `  ${name}  `);
await roomy(s, "name dialog");
if (shots) await s.shot(`${shots}/saved-views-name-${w}.png`);
await s.click("[data-view-name-submit]");
check(await s.wait("!document.querySelector('[data-view-name-dialog]')", 5000), `${tag}: the dialog closes once saved`);
let v = await row();
check(v?.page === "clients" && v.name === name && !v.shared, `${tag}: stored for clients, tidied name, private (${JSON.stringify(v && { ...v, query: undefined })})`);
check(v?.query?.view === "cards" && v.query.sort?.key === "name" && v.query.sort.dir === "asc", `${tag}: stored as the page read it (${JSON.stringify(v?.query)})`);

await s.go(`${base}/admin`);
await sidebar(s);
check(await s.wait(`!!${entry(name)}`, 6000), `${tag}: after a reload the view sits in the sidebar`);
check(await s.ev(`(() => { const g = ${entry(name)}.closest('[role=group]'); return !!g && document.getElementById(g.getAttribute('aria-labelledby'))?.textContent.includes('Clients'); })()`), `${tag}: under Clients`);
check(await s.ev(`${entry(name)}.getAttribute('href') === '/admin/clients?view=cards&sort=name'`), `${tag}: it links to the saved address, layout included`);
if (phone) check(await s.ev(`${entry(name)}.getBoundingClientRect().height >= 44`), `${tag}: the entry is 44px tall in the drawer`);
await s.ev(`${entry(name)}.click()`);
check(await s.wait("location.search === '?view=cards&sort=name'", 6000), `${tag}: opening it shows the saved address`);
if (phone) check(await s.wait("!document.querySelector('dialog[open]')", 3000), `${tag}: the drawer closes once the view opens`);
await sidebar(s);
check(await s.wait(`${entry(name)}?.getAttribute('aria-current') === 'page'`, 4000), `${tag}: the view is marked as the page on screen`);
check(await s.ev(`(() => { const r = ${entry(name)}.closest('.astryx-side-nav-item').getBoundingClientRect(), n = document.querySelector('${phone ? "dialog[open] nav" : SIDE}').getBoundingClientRect(); return r.right <= n.right; })()`), `${tag}: the view's row, menu included, stays inside the sidebar`);
await s.wait("!!document.querySelector(':is(main, [role=main]) h1')", 6000);
if (shots) await s.shot(`${shots}/saved-views-sidebar-${w}.png`);

// rename and share from the view's own menu
await pick(s, name, "Renommer");
check(await s.wait(`document.querySelector('[data-view-name-dialog] input')?.value === ${JSON.stringify(name)}`, 4000), `${tag}: rename starts from the current name`);
await s.fill("[data-view-name-dialog] input", renamed);
await s.click("[data-view-name-submit]");
check(await s.wait(`!!${entry(renamed)}`, 6000), `${tag}: the sidebar shows the new name`);
await pick(s, renamed, "Partager avec l'équipe");
check(await s.wait(`!!${entry(renamed)}?.querySelector('[data-saved-shared]')`, 6000), `${tag}: a shared view carries the team mark`);
v = await row();
check(v?.name === renamed && v.shared, `${tag}: renamed and shared in the database`);
s.close();

// ---- the manager sees the shared view, opens it, and cannot change it
const m = await open(w, h);
await loginAs(m, base, team.manager);
await m.go(`${base}/admin/clients`);
await sidebar(m);
check(await m.wait(`!!${entry(renamed)}`, 6000), `${tag} manager: sees the team's shared view`);
check(!(await m.ev(`!!document.querySelector('button[aria-label="Actions de la vue ${renamed}"]')`)), `${tag} manager: no menu on someone else's view`);
await m.ev(`${entry(renamed)}.click()`);
check(await m.wait("location.search === '?view=cards&sort=name'", 6000), `${tag} manager: it opens the same list`);
m.close();

// ---- the owner deletes it
const o = await open(w, h);
await loginAs(o, base, team.staff);
await o.go(`${base}/admin/clients?view=cards&sort=name`);
await pick(o, renamed, "Supprimer");
check(await o.wait("!!document.querySelector('[data-saved-delete]')", 4000), `${tag}: delete asks first`);
if (shots) await o.shot(`${shots}/saved-views-delete-${w}.png`);
await o.click("[data-saved-delete]");
check(await o.wait("location.pathname === '/admin/clients' && location.search === ''", 6000), `${tag}: deleting the view on screen goes back to the plain list`);
await sidebar(o);
check(await o.wait(`!${entry(renamed)}`, 6000), `${tag}: gone from the sidebar`);
check(!(await row()), `${tag}: gone from the database`);
o.close();

process.exit(done() ? 1 : 0);

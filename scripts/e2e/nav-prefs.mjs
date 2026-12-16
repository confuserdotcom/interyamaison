// CON-91: each person's own sidebar. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/nav-prefs.mjs http://localhost:3112 390 844
// Staff opens "Personnaliser le menu" from the account menu, hides an entry, and the sidebar drops
// it at once; after a reload it is still gone (saved in admin_prefs). The page is still reachable
// by its link, and while it is open its entry shows greyed. Moving an entry up changes the
// sidebar's order. Rétablir brings back the role's sidebar and empties the saved sidebar. The artisan's
// sidebar does not change. A row saved by the old 20-entry sidebar is read as places (ADR 0021):
// the artisan who hid Matériaux and Achats no longer sees Stock, and the row is left as it was.
import { supabaseStatus } from "../db/local-status.mjs";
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
const shot = async (b, n) => shots && b.shot(`${shots}/nav-prefs-${n}-${w}.png`);

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function userId(email) {
  for (let page = 1; ; page++) {
    const { users } = (await svc.auth.admin.listUsers({ page, perPage: 500 })).data;
    const u = users.find((x) => x.email === email);
    if (u) return u.id;
    if (users.length < 500) throw new Error(`no user ${email}`);
  }
}
const prefsOf = async (id) => (await svc.from("admin_prefs").select("nav").eq("user_id", id).maybeSingle()).data?.nav ?? null;

const staffId = await userId(team.staff.email);
const artisanId = await userId(team.artisan.email);
// start clean, so an earlier failed run does not decide this one
await svc.from("admin_prefs").delete().in("user_id", [staffId, artisanId]);

const SIDE = phone ? "dialog[open]" : 'nav[data-nav="side"]';
async function sidebar(b) {
  if (!phone) return;
  if (await b.ev("!!document.querySelector('dialog[open] nav')")) return;
  await b.wait("!!document.querySelector('[data-nav-more]')", 8000);
  await b.click("[data-nav-more]");
  await b.wait("!!document.querySelector('dialog[open] nav')", 4000);
  await sleep(300);
}
async function closeSidebar(b) {
  if (phone && (await b.ev("!!document.querySelector('dialog[open] nav')"))) { await b.key("Escape"); await sleep(400); }
}
const keysIn = (b) => b.ev(`[...document.querySelectorAll('${SIDE} [data-nav-key]')].map((e) => e.dataset.navKey)`);
const menuItem = (label) => `[...document.querySelectorAll('[role=menuitem]')].find((e) => e.checkVisibility() && e.textContent.includes(${JSON.stringify(label)}))`;

async function openEditor(b) {
  await closeSidebar(b);
  await b.click("[data-user-menu]");
  check(await b.wait(`!!${menuItem("Personnaliser le menu")}`, 4000), `${tag}: the account menu offers "Personnaliser le menu"`);
  await b.ev(`${menuItem("Personnaliser le menu")}.click()`);
  check(await b.wait("!!document.querySelector('[data-nav-editor]')", 4000), `${tag}: the editor opens`);
  await sleep(500);
}
async function closeEditor(b) {
  await b.key("Escape");
  await b.wait("!document.querySelector('[data-nav-editor]')", 3000);
  await sleep(300);
}

const b = await open(w, h);
await loginAs(b, base, team.staff);
await b.go(`${base}/admin`);
await b.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);

// ---- the editor lists every section with its entries
await openEditor(b);
await shot(b, "editor");
const target = await b.ev(`(() => { const r = document.querySelector('[data-pref-section]:not([data-pref-section="principal"]) [data-pref-row]'); return r && { key: r.dataset.prefRow, label: r.textContent.trim() }; })()`);
check(!!target, `${tag}: the editor lists entries beyond the main four`);
await closeEditor(b);
await sidebar(b);
const href = await b.ev(`(() => { const e = document.querySelector('${SIDE} [data-nav-key="${target.key}"]'); const a = e?.matches('a') ? e : e?.querySelector('a'); return a && new URL(a.href).pathname; })()`);
check(!!href, `${tag}: ${target.key} is in the sidebar before it is hidden`);
await openEditor(b);
if (phone) {
  const small = await b.ev(`[...document.querySelectorAll('[data-nav-editor] button, [data-pref-switch], [data-nav-editor] [role=img]')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).length`);
  check(small === 0, `${tag}: every control in the editor is 44px tall (${small} small)`);
}
check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag}: no sideways scroll with the editor open`);

// ---- hide one: the sidebar drops it at once, and it is saved
await b.click(`[data-pref-switch="${target.key}"] input`);
await sleep(300);
check(await b.ev(`!document.querySelector('[data-pref-switch="${target.key}"] input').checked`), `${tag}: the switch turns off`);
await closeEditor(b);
await sidebar(b);
check(!(await keysIn(b)).includes(target.key), `${tag}: ${target.key} leaves the sidebar at once`);
await shot(b, "hidden");
let saved = false;
for (let t = 0; t < 20 && !saved; t++) { saved = (await prefsOf(staffId))?.hidden?.includes(target.key); if (!saved) await sleep(250); }
check(saved, `${tag}: the choice is saved in admin_prefs`);
check((await prefsOf(staffId))?.v === 2, `${tag}: the saved sidebar is version 2 (place keys)`);

// ---- after a reload it is still gone; the page itself still opens by its link, greyed while open
await b.go(`${base}/admin`);
await b.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
await sidebar(b);
check(!(await keysIn(b)).includes(target.key), `${tag}: still hidden after a reload`);
await closeSidebar(b);
await b.go(`${base}${href}`);
await b.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
check((await b.url()).startsWith(href), `${tag}: a hidden page still opens by its link`);
await sidebar(b);
check(await b.ev(`!!document.querySelector('${SIDE} [data-nav-key="${target.key}"][data-muted]')`), `${tag}: while open, its entry shows greyed`);
await shot(b, "muted");
await closeSidebar(b);

// ---- move the second main entry up: the sidebar's order follows
await openEditor(b);
const before = await b.ev(`[...document.querySelectorAll('[data-pref-section="principal"] [data-pref-row]')].map((e) => e.dataset.prefRow)`);
await b.click(`[data-pref-up="${before[1]}"]`);
await sleep(300);
await closeEditor(b);
await sidebar(b);
const after = (await keysIn(b)).filter((k) => before.includes(k));
check(after[0] === before[1] && after[1] === before[0], `${tag}: moving ${before[1]} up puts it first (${after.join(",")})`);
await closeSidebar(b);

// ---- another person's sidebar is their own: the artisan keeps the default order
const m = await open(w, h);
await loginAs(m, base, team.artisan);
await m.go(`${base}/admin`);
await m.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
await sidebar(m);
const theirs = await keysIn(m);
check(theirs[0] === "today", `${tag}: another person's sidebar keeps its order (${theirs.slice(0, 3).join(",")})`);
check((await prefsOf(artisanId)) === null, `${tag}: no row was written for them`);
// a row from the old sidebar: page keys, no version
const old = { hidden: ["stock", "purchases", "production"], order: ["deliveries"] };
await svc.from("admin_prefs").upsert({ user_id: artisanId, nav: old });
await m.go(`${base}/admin`);
await m.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
await sidebar(m);
const migrated = await keysIn(m);
check(!migrated.includes("stock") && migrated.includes("atelier"), `${tag}: an old row is read as places: Stock hidden, Atelier kept (${migrated.join(",")})`);
check(JSON.stringify(await prefsOf(artisanId)) === JSON.stringify(old), `${tag}: reading an old row does not rewrite it`);
await svc.from("admin_prefs").delete().eq("user_id", artisanId);
m.close();

// ---- Rétablir: back to the role's sidebar, the saved sidebar emptied (the row stays for the language)
await openEditor(b);
await b.click("[data-pref-reset]");
await sleep(300);
await closeEditor(b);
await sidebar(b);
const reset = await keysIn(b);
check(reset.includes(target.key), `${tag}: Rétablir shows ${target.key} again`);
check(reset.filter((k) => before.includes(k)).join() === before.join(), `${tag}: Rétablir restores the default order`);
let gone = false;
const empty = (n) => n === null || (!n.hidden?.length && !n.order?.length);
for (let t = 0; t < 20 && !gone; t++) { gone = empty(await prefsOf(staffId)); if (!gone) await sleep(250); }
check(gone, `${tag}: Rétablir empties the saved sidebar`);
await shot(b, "reset");

check(b.errors.length === 0, `${tag}: no page errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
process.exit(done());

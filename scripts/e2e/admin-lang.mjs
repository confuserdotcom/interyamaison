// CON-97: the admin language. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/admin-lang.mjs http://localhost:3112 390 844
// Staff picks English in the account menu: the frame (sidebar, top bar, phone bar, account menu)
// and <html lang> switch at once, the choice is saved in admin_prefs.lang and in this device's
// cookie, and a reload is English from the first byte. A second device, signed in as the same
// person, takes the choice on by itself. Picking Français brings it all back.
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
const shot = async (b, n) => shots && b.shot(`${shots}/admin-lang-${n}-${w}.png`);

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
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
const langOf = async (id) => (await svc.from("admin_prefs").select("lang").eq("user_id", id).maybeSingle()).data?.lang ?? null;
const staffId = await userId(team.staff.email);
await svc.from("admin_prefs").delete().eq("user_id", staffId);

const htmlLang = (b) => b.ev("document.documentElement.lang");
// what the server sends for this page, before any script runs
const firstByteLang = (b) => b.ev(`fetch(location.href).then((r) => r.text()).then((t) => (t.match(/<html[^>]*lang="([a-z]+)"/) || [])[1])`);
const accountLabel = (b) => b.ev(`document.querySelector('[data-user-menu]').getAttribute('aria-label')`);
const frame = (b) => b.ev(`(() => phoneBar() ?? desk())()
  function phoneBar() { const n = document.querySelector('nav[data-nav="bar"]'); return n && n.checkVisibility() ? n.getAttribute('aria-label') : null; }
  function desk() { return document.querySelector('[data-search-open]')?.textContent.trim(); }`);
const firstEntry = (b) => b.ev(`(() => { const n = document.querySelector('nav[data-nav="${phone ? "bar" : "side"}"] ${phone ? "a" : "[data-nav-key]"}'); return n?.textContent.trim(); })()`);

async function pick(b, l) {
  await b.click("[data-user-menu]");
  check(await b.wait(`!!document.querySelector('[data-lang-choice="${l}"]')`, 4000), `${tag}: the account menu offers ${l}`);
  await sleep(300);
  await shot(b, `menu-before-${l}`);
  await b.click(`[data-lang-choice="${l}"]`);
  check(await b.wait(`document.documentElement.lang === "${l}"`, 3000), `${tag}: html lang turns ${l} at once`);
  await sleep(300);
  await shot(b, `menu-${l}`);
  await b.key("Escape");
  await sleep(300);
}

const b = await open(w, h);
await loginAs(b, base, team.staff);
await b.go(`${base}/admin`);
await b.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
check((await htmlLang(b)) === "fr", `${tag}: French by default`);
check((await accountLabel(b)).includes("menu du compte"), `${tag}: the account menu is named in French`);

// ---- English
await pick(b, "en");
check(await b.wait(`document.querySelector('[data-user-menu]').getAttribute('aria-label').includes('account menu')`, 4000), `${tag}: the account menu is named in English`);
const f = await frame(b);
check(phone ? f === "Admin, shortcuts" : f?.startsWith("Search…"), `${tag}: the frame speaks English (${f})`);
const first = await firstEntry(b);
check(first?.startsWith("Today"), `${tag}: the first entry reads Today (${first})`);
let saved = null;
for (let t = 0; t < 20 && saved !== "en"; t++) { saved = await langOf(staffId); if (saved !== "en") await sleep(250); }
check(saved === "en", `${tag}: the choice is saved in admin_prefs.lang`);
check((await b.ev("document.cookie")).includes("adm-lang=en"), `${tag}: and in this device's cookie`);
await shot(b, "en");

// ---- a reload is English from the first byte
await b.go(`${base}/admin`);
await b.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
check((await htmlLang(b)) === "en" && (await firstByteLang(b)) === "en", `${tag}: a reload is English from the first byte`);
check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag}: no sideways scroll in English`);

// ---- another device: it takes the saved choice on by itself
const m = await open(w, h);
await loginAs(m, base, team.staff);
await m.go(`${base}/admin`);
await m.wait("!!document.querySelector(':is(main, [role=main]) h1')", 8000);
check(await m.wait(`document.documentElement.lang === "en"`, 6000), `${tag}: a second device follows the person's choice`);
await sleep(1000);
check((await m.ev("document.cookie")).includes("adm-lang=en") && (await firstByteLang(m)) === "en", `${tag}: and keeps it for its next first byte`);
check(m.errors.length === 0, `${tag}: no page errors on the second device (${m.errors.slice(0, 2).join(" | ")})`);
m.close();

// ---- back to French
await pick(b, "fr");
check(await b.wait(`document.querySelector('[data-user-menu]').getAttribute('aria-label').includes('menu du compte')`, 4000), `${tag}: French again`);
saved = null;
for (let t = 0; t < 20 && saved !== "fr"; t++) { saved = await langOf(staffId); if (saved !== "fr") await sleep(250); }
check(saved === "fr", `${tag}: French is saved`);

check(b.errors.length === 0, `${tag}: no page errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
await svc.from("admin_prefs").delete().eq("user_id", staffId);
process.exit(done());

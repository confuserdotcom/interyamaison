// CON-310 step 2: the set-up guide on Aujourd'hui. Against a local build with a local database:
//   npm run e2e:guide   (or: npm run db:seed-users && node scripts/e2e/guide.mjs http://localhost:3112 1440 900)
// The owner sees "Préparez votre atelier" with how far along they are. A task ticks itself when the
// work is really done: the atelier's details saved in Réglages tick "Vérifiez les coordonnées".
// "Comment faire" opens the task's help article; the main button goes to the next task. Hidden, the
// guide stays hidden after a reload, comes back with Undo, and comes back from the Aide page. The
// workshop team sees its own list; the accountant has none. English; every control big enough to tap.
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
const st = await supabaseStatus();
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };

async function signIn(who) {
  const m = await open(w, h);
  await m.go(`${base}/admin/login`);
  await m.fill('input[name="email"]', who.email);
  await m.fill('input[name="password"]', who.password);
  await m.click("[data-login]");
  await m.wait("!location.pathname.startsWith('/admin/login')");
  // the two-step code is asked on the first page that needs it
  await m.go(`${base}/admin/settings`);
  await m.wait("!!document.querySelector('input[name=code], [data-help-button]')", 15000);
  if (await m.ev("!!document.querySelector('input[name=code]')")) {
    await m.fill('input[name="code"]', await freshCode(who.totpSecret));
    await m.click("[data-verify]");
    await m.wait("!location.pathname.startsWith('/admin/mfa')", 15000);
  }
  return m;
}
const users = ok(await svc.auth.admin.listUsers({ perPage: 1000 })).users;
const idOf = (who) => users.find((u) => u.email === who.email)?.id;
const resetGuide = (who) => svc.from("admin_prefs").update({ onboarding: {} }).eq("user_id", idOf(who));
const home = async (m) => { await m.go(`${base}/admin`); await m.wait("!!document.querySelector('[data-today]')", 15000); };
const task = (id) => `[data-guide-task=${id}]`;
const screen = async (m, name) => {
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await m.ev(`[...document.querySelectorAll("[data-guide] :is(button, a)")].filter((e) => e.checkVisibility())
    .filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30) + " " + Math.round(e.getBoundingClientRect().height) + "px")`);
  check(small.length === 0, `${tag} ${name}: every control is big enough to tap (${small.join(", ")})`);
};

const facts = ok(await svc.from("business_facts").select("updated_by").eq("id", 1).single());
const m = await signIn(team.owner);
try {
  // as if nobody had saved the atelier's details yet: the database's own trigger clears who did
  ok(await svc.from("business_facts").update({ updated_by: null }).eq("id", 1).select("id"));
  await resetGuide(team.owner);
  await home(m);
  check(await m.wait("!!document.querySelector('[data-guide]')", 5000), `${tag} the owner sees the set-up guide on Aujourd'hui`);
  const rows = await m.ev("[...document.querySelectorAll('[data-guide-task]')].map((r) => r.dataset.guideTask)");
  check(JSON.stringify(rows) === JSON.stringify(["coordonnees", "factures", "equipe", "produit", "materiaux", "vente"]), `${tag} six tasks, in order (${rows.join(", ")})`);
  const [n, of] = await m.ev("[Number(document.querySelector('[data-guide]').dataset.guide), Number(document.querySelector('[data-guide]').dataset.guideTotal)]");
  check(new RegExp(`^${n} sur ${of} faits$`).test(await m.ev("document.querySelector('[data-guide-count]').textContent")), `${tag} it says how far along (${n} of ${of})`);
  check(await m.ev(`!document.querySelector('${task("coordonnees")}').dataset.done`), `${tag} the atelier's details are still to check`);
  const main = (id) => m.ev(`document.querySelector('${task(id)} [data-guide-go]')?.classList.contains('bg-[var(--color-accent)]') ?? false`);
  check(await main("coordonnees"), `${tag} the first task left carries the main button`);
  const others = await m.ev("[...document.querySelectorAll('[data-guide-task]:not([data-done]) [data-guide-go]')].slice(1).filter((b) => b.classList.contains('bg-[var(--color-accent)]')).length");
  check(others === 0, `${tag} and only that one`);
  await screen(m, "guide");
  await m.shot(`${shots}/con-310-guide-${w}.png`);

  // "Comment faire" opens the task's article beside the page
  const helped = await m.ev("document.querySelector('[data-guide-help]')?.dataset.guideHelp ?? ''");
  if (helped) {
    await m.click(`[data-guide-help="${helped}"]`);
    check(await m.wait(`!!document.querySelector('[data-help-panel] [data-help-article="${helped}"]')?.checkVisibility()`, 8000), `${tag} "Comment faire" opens its help article (${helped})`);
    await m.key("Escape");
  }

  // the work done for real ticks the task: the owner saves the atelier's details
  // Réglages is a heavy page: on the slow runner it took over 15 s (CON-281). Press again only if the page never left.
  const atSettings = "location.pathname === '/admin/settings' && !!document.querySelector('[data-save]')";
  await m.click(`${task("coordonnees")} [data-guide-go]`);
  if (!(await m.wait(atSettings, 30000)) && (await m.ev("location.pathname")) !== "/admin/settings") await m.click(`${task("coordonnees")} [data-guide-go]`);
  check(await m.wait(atSettings, 30000), `${tag} "Commencer" opens Réglages`);
  await m.click("[data-save]");
  check(await m.wait("!!document.querySelector('.alert-ok')", 10000), `${tag} the details save`);
  await home(m);
  check(await m.wait(`!!document.querySelector('${task("coordonnees")}')?.dataset.done`, 8000), `${tag} and "Vérifiez les coordonnées" ticks itself`);
  check(Number(await m.ev("document.querySelector('[data-guide]').dataset.guide")) === n + 1, `${tag} the count moves on by one`);

  // hidden: stays hidden, Undo brings it back, and so does the Aide page
  await m.click("[data-guide-hide]");
  check(await m.wait("!document.querySelector('[data-guide]')", 5000), `${tag} the guide can be hidden`);
  check(await m.wait("/Guide masqué/.test(document.querySelector('.adm-toasts')?.innerText ?? '')", 5000), `${tag} with a note that it stays in the help`);
  await m.ev("[...document.querySelectorAll('.adm-toasts button')].find((b) => b.textContent.trim() === 'Annuler')?.click()");
  check(await m.wait("!!document.querySelector('[data-guide]')", 8000), `${tag} Undo brings it back`);
  await m.click("[data-guide-hide]");
  await m.wait("!document.querySelector('[data-guide]')", 5000);
  await home(m);
  check(await m.ev("!document.querySelector('[data-guide]')"), `${tag} hidden, it stays hidden after a reload`);
  await m.go(`${base}/admin/aide`);
  check(await m.wait("!!document.querySelector('[data-guide-show]')", 15000), `${tag} the Aide page offers it again`);
  await m.click("[data-guide-show]");
  check(await m.wait("location.pathname === '/admin' && !!document.querySelector('[data-guide]')", 15000), `${tag} and brings it back on Aujourd'hui`);

  // English
  await m.ev("document.cookie = 'adm-lang=en; path=/'");
  await home(m);
  const words = await m.ev("document.querySelector('[data-guide]').innerText");
  check(/Set up your workshop/.test(words) && /How to|Start/.test(words) && !/Préparez votre atelier|Comment faire/.test(words), `${tag} the guide reads in English`);
  await m.shot(`${shots}/con-310-guide-en-${w}.png`);
} finally {
  await m.ev("document.cookie = 'adm-lang=; path=/; max-age=0'").catch(() => {});
  if (facts.updated_by) await svc.from("business_facts").update({ updated_by: facts.updated_by }).eq("id", 1);
  await resetGuide(team.owner);
  m.close();
}

// the workshop team sees its own day; the accountant has nothing to set up
const s = await signIn(team.staff);
try {
  await resetGuide(team.staff);
  await home(s);
  check(await s.wait("!!document.querySelector('[data-guide]')", 5000), `${tag} staff see a guide of their own`);
  check(await s.ev("document.querySelector('[data-guide]').dataset.guideTotal") === "3", `${tag} with the three moves of their day`);
  // on a database where the team has already done all three, it thanks them instead of listing them
  const [doneN, title] = await s.ev("[document.querySelector('[data-guide]').dataset.guide, document.querySelector('#guide-title').textContent]");
  check(doneN === "3" ? title === "Vous êtes prêt" && (await s.ev("!!document.querySelector('[data-guide-done]')")) : title === "Bien démarrer", `${tag} titled for where they are (${doneN}/3: ${title})`);
} finally {
  s.close();
}
const a = await signIn(team.accountant);
try {
  await home(a);
  check(await a.ev("!document.querySelector('[data-guide]')"), `${tag} the accountant has no set-up guide`);
} finally {
  a.close();
}

process.exit(done() ? 1 : 0);

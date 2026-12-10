// CON-75: the catalogue list and the shop settings, on the admin kit. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/catalogue.mjs http://localhost:3112 390 844
// The manager imports the test catalogue if the database has none, filters by category and by
// search, hides a product (toast with Undo, the row moves to "Masqués", the site stops showing it),
// undoes it, and checks the settings page: one card per subject, a save button always in view.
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
const ok = ({ data, error }) => { if (error) throw error; return data; };

// the admin has no <main> yet (Backlog issue); the page's own part is the parent of its <h1>.
// A search box's tap target is its wrapper (the Astryx input inside is text height).
const screen = async (b, name) => {
  await b.ev("(() => { document.querySelector('h1').closest('header').parentElement.setAttribute('data-page', ''); return true; })()");
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll("[data-page] button, [data-page] a[class*=min-h-11], [data-page] input:not([type=hidden]), [data-page] textarea")]
    .filter((e) => e.offsetParent).map((e) => e.type === "checkbox" && e.closest("label") ? e.closest("label") : e.type === "search" ? e.parentElement : e)
    .filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30) + " " + Math.round(e.getBoundingClientRect().height) + "px")`);
  check(small.length === 0, `${tag} ${name}: every control is big enough to tap (${small.join(", ")})`);
};
const rows = (b) => b.ev("[...document.querySelectorAll('[data-product]')].map((e) => e.dataset.product)");

const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
if (team.manager.totpSecret) {
  await m.fill('input[name="code"]', totp(team.manager.totpSecret));
  await m.click("[data-verify]");
  await m.wait("location.pathname === '/admin'");
}

// ---- the catalogue
await m.go(`${base}/admin/produits`);
await m.wait("!!document.querySelector('[data-product], [data-catalogue-empty]')", 15000);
if (await m.ev("!!document.querySelector('[data-catalogue-empty]')")) {
  await m.click("[data-catalogue-empty] button");
  await m.wait("!!document.querySelector('[data-product]')", 15000);
}
// every product online, so the run starts from the same place
const before = ok(await svc.from("products").select("id, slug, active, category").order("position"));
const wasHidden = before.filter((p) => !p.active).map((p) => p.id);
if (wasHidden.length) { ok(await svc.from("products").update({ active: true }).in("id", wasHidden)); await m.go(`${base}/admin/produits`); }
try {
  const all = await rows(m);
  check(all.length === before.length, `${tag} catalogue: every product is listed (${all.length}/${before.length})`);
  check(await m.ev("document.querySelectorAll('[data-catalogue-group]').length") >= 2, `${tag} catalogue: grouped by category`);
  await screen(m, "catalogue");

  // a category chip
  const neon = before.filter((p) => p.category === "neons").map((p) => p.slug);
  await m.go(`${base}/admin/produits?cat=neons`);
  await m.wait("!!document.querySelector('[data-category-chips] [aria-current=page]')");
  const shown = await rows(m);
  check(shown.length === neon.length && shown.every((s) => neon.includes(s)), `${tag} catalogue: the Néons chip shows only neon (${shown.length}/${neon.length})`);
  check(await m.ev("!document.querySelector('[data-catalogue-group]')"), `${tag} catalogue: no group heading inside one category`);

  // search, accent-blind
  const one = ok(await svc.from("products").select("slug, data").eq("slug", before[0].slug).single());
  const word = one.data.name.split(/\s+/).sort((a, b) => b.length - a.length)[0];
  const plain = word.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  await m.go(`${base}/admin/produits?q=${encodeURIComponent(plain)}`);
  await m.wait("document.querySelectorAll('[data-product]').length > 0", 10000);
  check((await rows(m)).includes(one.slug), `${tag} catalogue: search "${plain}" finds ${one.data.name}`);
  await m.go(`${base}/admin/produits?q=zzzz-aucun`);
  await m.wait("!document.querySelector('[data-product]')", 10000);
  check(true, `${tag} catalogue: a search with no match shows no row`);

  // hide one product, then Undo
  await m.go(`${base}/admin/produits`);
  await m.wait("!!document.querySelector('[data-product]')");
  const target = before[0].slug;
  await m.click(`[data-product="${target}"] [data-product-online="hide"]`);
  check(await m.wait(`!document.querySelector('[data-product="${target}"]')`, 10000), `${tag} hide: the product leaves the online list`);
  check(await m.wait("/masqué du site/.test(document.body.innerText)", 5000), `${tag} hide: a toast says so`);
  check(ok(await svc.from("products").select("active").eq("slug", target).single()).active === false, `${tag} hide: stored`);
  const site = await open(w, h);
  await site.go(`${base}/fr/catalogue/${before[0].category}`);
  await site.wait("document.readyState === 'complete'");
  check(await site.ev(`![...document.querySelectorAll('a[href]')].some((a) => a.getAttribute('href').includes('/produit/${target}'))`), `${tag} hide: the shop no longer links to it`);
  site.close();
  await m.wait(`(() => { const t = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Annuler'); if (t) t.click(); return !!t; })()`, 5000);
  check(await m.wait(`!!document.querySelector('[data-product="${target}"]')`, 10000), `${tag} undo: the product is back online`);
  check(ok(await svc.from("products").select("active").eq("slug", target).single()).active === true, `${tag} undo: stored`);

  // hide from the list, put back from "Masqués"
  await m.click(`[data-product="${target}"] [data-product-online="hide"]`);
  await m.wait(`!document.querySelector('[data-product="${target}"]')`, 10000);
  await m.go(`${base}/admin/produits?tab=hidden`);
  await m.wait(`!!document.querySelector('[data-product="${target}"]')`, 10000);
  check((await rows(m)).length === 1, `${tag} hidden tab: lists the hidden product only`);
  await m.click(`[data-product="${target}"] [data-product-online="show"]`);
  check(await m.wait(`!document.querySelector('[data-product="${target}"]')`, 10000), `${tag} hidden tab: "Remettre en ligne" puts it back`);
  check(ok(await svc.from("products").select("active").eq("slug", target).single()).active === true, `${tag} hidden tab: stored`);
} finally {
  ok(await svc.from("products").update({ active: true }).in("id", before.map((p) => p.id)));
  if (wasHidden.length) ok(await svc.from("products").update({ active: false }).in("id", wasHidden));
}

// ---- the shop settings
await m.go(`${base}/admin/boutique`);
await m.wait("!!document.querySelector('[data-shop-save]')");
check(await m.ev("document.querySelectorAll('form:has([data-shop-save]) > section').length") === 7, `${tag} settings: one card per subject (${await m.ev("document.querySelectorAll('form:has([data-shop-save]) > section').length")})`);
await screen(m, "settings");
// a checkbox sits on the same line as its words (admin.css once stacked them)
check(await m.ev("[...document.querySelectorAll('[data-options] label, form:has([data-shop-save]) label:has(input[type=checkbox])')].every((l) => { const i = l.querySelector('input').getBoundingClientRect(), r = l.getBoundingClientRect(); return r.height <= 48 && i.top >= r.top && i.bottom <= r.bottom; })"), `${tag} settings: each checkbox is on one line with its words`);
// the label names its field (screen readers, and a tap on the label focuses it)
check(await m.ev("[...document.querySelectorAll('form:has([data-shop-save]) input:not([type=hidden]):not([type=checkbox]), form:has([data-shop-save]) textarea')].every((e) => e.labels?.length || e.getAttribute('aria-labelledby'))"), `${tag} settings: every field has a label`);
// the save button stays on screen at the top and at the bottom of the page
const inView = "(() => { const r = document.querySelector('[data-shop-save]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()";
check(await m.ev(inView), `${tag} settings: Enregistrer is in view at the top`);
await m.ev("scrollTo(0, document.body.scrollHeight / 2)");
check(await m.ev(inView), `${tag} settings: Enregistrer is in view half-way down`);
const tabbar = await m.ev("innerHeight - (parseFloat(getComputedStyle(document.querySelector('.adm') ?? document.body).getPropertyValue('--adm-tabbar-h')) || 0)");
check(await m.ev(`document.querySelector('[data-shop-save]').getBoundingClientRect().bottom <= ${tabbar}`), `${tag} settings: Enregistrer sits above the tab bar`);
// saving unchanged settings answers next to the button
await m.click("[data-shop-save]");
check(await m.wait("/Enregistré/.test(document.querySelector('[data-shop-save]').parentElement.innerText)", 10000), `${tag} settings: "Enregistré" next to the button`);
m.close();

process.exit(done() ? 1 : 0);

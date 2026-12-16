// Phase 11: the ideas journal lives in the database and is written in the admin.
// An article is hidden (not on the site), a draft (on the site, kept out of Google) or reviewed
// (in Google and the sitemap). It needs its English before it goes on the site.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/journal.mjs http://localhost:3187 390 844
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const anon = createClient(st.API_URL, st.ANON_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
// articles need catalogue.write (roles, 20261214000007): the manager has it, staff does not,
// and the manager's rights hold only after the second step (aal2)
ok(await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
ok(await staffDb.auth.signInWithPassword({ email: team.manager.email, password: team.manager.password }));
{
  const factor = ok(await staffDb.auth.mfa.listFactors()).totp[0];
  ok(await staffDb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: await freshCode(team.manager.totpSecret) }));
}
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const slug = `test-miroir-${run}-${w}`;
const dbSlug = `test-db-${run}-${w}`;

const screen = async (b, name, scope) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  // a radio's target is its whole label
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} input:not([type=hidden]), ${scope} select, ${scope} .subnav a`)})]
    .filter((e) => e.offsetParent).map((e) => e.type === "radio" ? e.closest("label") : e)
    .filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is big enough (${small.join(", ")})`);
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
const status = async (url) => (await fetch(url)).status;
const sitemap = async () => (await fetch(`${base}/sitemap.xml`)).text();
const noindex = (b) => b.ev(`document.querySelector('meta[name=robots]')?.content.includes('noindex') ?? false`);
const rowStatus = async (s) => (await svc.from("journal_articles").select("status").eq("slug", s).maybeSingle()).data?.status;

const BODY_FR = `Une entrée étroite demande un miroir ${run} qui ne déborde pas.\n\n## La largeur\n\nGardez dix centimètres de mur de chaque côté.\nUne ligne suivante rejoint ce paragraphe.\n\nUn second paragraphe.`;
const BODY_EN = `A narrow hall needs a mirror ${run} that stays inside the wall.\n\n## The width\n\nKeep ten centimetres of wall on each side.\n\nA second paragraph.`;

try {
  // ---- the database: visitors read only what is on the site, the team writes, English is required to show
  ok(await staffDb.from("journal_articles").insert({ slug: dbSlug, title_fr: "Caché", description_fr: "d", body_fr: "p" }).select("id"));
  check(((await anon.from("journal_articles").select("slug").eq("slug", dbSlug)).data ?? []).length === 0, `${tag} db: a visitor can't read a hidden article`);
  check(((await anon.from("journal_articles").select("slug").eq("status", "draft")).data ?? []).length >= 4, `${tag} db: a visitor reads the articles on the site`);
  check(!!(await anon.from("journal_articles").insert({ slug: `x-${run}`, title_fr: "x", description_fr: "x", body_fr: "x" })).error, `${tag} db: a visitor can't write`);
  const noEn = await staffDb.from("journal_articles").update({ status: "draft" }).eq("slug", dbSlug).select("id");
  check(noEn.error?.code === "23514", `${tag} db: no English, no showing (${noEn.error?.code})`);
  check(!!(await staffDb.from("journal_articles").insert({ slug: "Bad Slug", title_fr: "x", description_fr: "x", body_fr: "x" })).error, `${tag} db: refuses a bad address`);
  check(!!(await staff.from("journal_articles").insert({ slug: `s-${run}`, title_fr: "x", description_fr: "x", body_fr: "x" })).error, `${tag} db: staff without the catalogue right can't write`);
  check(((await staff.from("journal_articles").delete().eq("slug", dbSlug).select("id")).data ?? []).length === 0, `${tag} db: staff can't delete`);
  check(((await staffDb.from("journal_articles").delete().eq("slug", dbSlug).select("id")).data ?? []).length === 1, `${tag} db: the manager deletes`);

  // ---- the list: the four first articles, as drafts
  const s = await login(team.manager);
  await s.go(`${base}/admin/journal`);
  check(await s.wait("document.querySelectorAll('[data-article]').length >= 4"), `${tag} list: shows the articles`);
  check(await s.ev(`document.querySelector('[data-article="hauteur-miroir-salle-de-bain"]')?.dataset.status === "draft"`), `${tag} list: the first articles are on the site, not yet reviewed`);
  await s.click("[data-user-menu]");
  check(await s.wait(`!!document.querySelector('[data-account-link="/admin/journal"]')?.checkVisibility()`, 3000), `${tag} list: "Journal" is in the account menu`);
  await s.key("Escape");
  // the sidebar is a drawer on phone, closed: the sub-menu above is what shows there
  if (w >= 768) check(await s.ev(`!!document.querySelector('nav[data-nav="side"] a[href="/admin/journal"][aria-current=page]')`), `${tag} list: "Journal" is current in the main menu`);
  await screen(s, "journal list", "main");
  if (process.env.SHOTS) await s.shot(`${process.env.SHOTS}/journal-list-${w}.png`, { full: true });

  // ---- a new article: mistakes are named, then saved hidden with French only
  await s.click('a[href="/admin/journal/nouveau"]');
  await s.wait("!!document.querySelector('[data-article-form]')");
  // CON-172: nobody invents the address, it follows the title until someone edits it
  await s.fill("#title_fr", "Miroir d'entrée étroite");
  check(await s.wait(`document.querySelector('#slug').value === "miroir-d-entree-etroite"`), `${tag} new: the address follows the title`);
  await s.fill("#slug", "Mon Article");
  await s.fill("#title_fr", "Autre titre");
  check(await s.ev(`document.querySelector('#slug').value === "Mon Article"`), `${tag} new: an address typed by hand stays`);
  await s.fill("#title_fr", "");
  await s.click("[data-article-save]");
  check(await s.wait(`document.querySelector('#slug')?.getAttribute('aria-invalid') === "true"`), `${tag} new: a bad address is flagged`);
  check(await s.ev(`document.querySelector('#title_fr')?.getAttribute('aria-invalid') === "true" && document.querySelector('#body_fr')?.getAttribute('aria-invalid') === "true"`), `${tag} new: missing title and text are flagged`);
  check(await s.ev(`document.querySelector('#slug').value === "mon article"`), `${tag} new: what was typed stays in the form`);
  await s.fill("#slug", slug);
  await s.fill("#title_fr", `Un miroir pour une entrée étroite ${run}`);
  await s.fill("#description_fr", "Largeur, hauteur et lumière pour un couloir.");
  await s.fill("#body_fr", BODY_FR);
  await s.click("[data-article-save]");
  check(await s.wait(`location.pathname === "/admin/journal/${slug}"`, 10000), `${tag} new: saved, opens the article`);
  check(await s.wait(`/Article créé/.test(document.body.textContent)`), `${tag} new: says it was created`);
  check(await s.ev(`document.querySelector('#slug').readOnly`), `${tag} edit: the address no longer changes`);
  check(await rowStatus(slug) === "hidden", `${tag} db: a new article starts hidden`);
  await screen(s, "article form", "main");
  if (process.env.SHOTS) await s.shot(`${process.env.SHOTS}/journal-form-${w}.png`, { full: true });
  check(await status(`${base}/fr/journal/${slug}`) === 404, `${tag} site: a hidden article is not there`);

  // ---- showing it from the list without English is refused, and said
  await s.go(`${base}/admin/journal`);
  await s.click(`[data-article="${slug}"] [data-to="draft"]`);
  check(await s.wait(`/il manque l'anglais/.test(document.body.textContent)`), `${tag} list: says the English is missing`);
  check(await rowStatus(slug) === "hidden", `${tag} db: still hidden`);
  check(await s.ev(`/anglais à écrire/.test(document.querySelector('[data-article="${slug}"]').textContent)`), `${tag} list: flags the missing English`);

  // ---- the English, then on the site as a draft
  await s.go(`${base}/admin/journal/${slug}`);
  await s.click('input[name=status][value=draft]');
  await s.click("[data-article-save]");
  check(await s.wait(`document.querySelector('#title_en')?.getAttribute('aria-invalid') === "true"`), `${tag} edit: the form asks for the English before showing it`);
  await s.fill("#title_en", `A mirror for a narrow hall ${run}`);
  await s.fill("#description_en", "Width, height and light for a corridor.");
  await s.fill("#body_en", BODY_EN);
  await s.click("[data-article-save]");
  check(await s.wait(`/à jour sur le site/.test(document.body.textContent)`, 10000), `${tag} edit: saved, on the site`);
  check(await rowStatus(slug) === "draft", `${tag} db: now a draft on the site`);

  const v = await open(w, h);
  await v.go(`${base}/fr/journal/${slug}`);
  check(await v.wait(`document.querySelector('h1')?.textContent === "Un miroir pour une entrée étroite ${run}"`), `${tag} site fr: the new article opens`);
  const prose = await v.ev(`[...document.querySelectorAll('.prose h2, .prose p')].map((e) => e.tagName + ":" + e.textContent)`);
  check(JSON.stringify(prose) === JSON.stringify([`P:Une entrée étroite demande un miroir ${run} qui ne déborde pas.`, "H2:La largeur", "P:Gardez dix centimètres de mur de chaque côté. Une ligne suivante rejoint ce paragraphe.", "P:Un second paragraphe."]),
    `${tag} site fr: heading and paragraphs as typed (${JSON.stringify(prose)})`);
  check(await noindex(v), `${tag} site: a draft stays out of Google`);
  check(!(await sitemap()).includes(slug), `${tag} sitemap: no draft`);
  await screen(v, "article page", "main");
  await v.go(`${base}/fr/journal`);
  check(await v.ev(`[...document.querySelectorAll('.journal-list a')].some((a) => a.getAttribute('href') === "/fr/journal/${slug}")`), `${tag} site: listed in the journal`);
  await v.go(`${base}/en/journal/${slug}`);
  check(await v.ev(`document.querySelector('h1')?.textContent === "A mirror for a narrow hall ${run}" && [...document.querySelectorAll('.prose h2')].some((e) => e.textContent === "The width")`), `${tag} site en: in English`);

  // ---- reviewed: in Google and the sitemap
  await s.go(`${base}/admin/journal`);
  await s.click(`[data-article="${slug}"] [data-to="reviewed"]`);
  check(await s.wait(`document.querySelector('[data-article="${slug}"]')?.dataset.status === "reviewed"`), `${tag} list: marked reviewed`);
  await v.go(`${base}/fr/journal/${slug}`);
  check(!(await noindex(v)), `${tag} site: a reviewed article can be indexed`);
  const sm = await sitemap();
  check(sm.includes(`/fr/journal/${slug}`) && sm.includes(`/en/journal/${slug}`), `${tag} sitemap: lists it in both languages`);

  // ---- an edit shows at once; a stale tab is told
  await s.go(`${base}/admin/journal/${slug}`);
  await s.wait("!!document.querySelector('[data-article-form]')");
  ok(await svc.from("journal_articles").update({ description_fr: "Changé ailleurs." }).eq("slug", slug).select("id"));
  await s.fill("#title_fr", `Titre écrasé ${run}`);
  await s.click("[data-article-save]");
  check(await s.wait(`/Modifié entre-temps/.test(document.body.textContent)`), `${tag} edit: someone else's change is not overwritten`);
  await s.go(`${base}/admin/journal/${slug}`);
  await s.fill("#title_fr", `Un couloir, un miroir ${run}`);
  await s.click("[data-article-save]");
  await s.wait(`/à jour sur le site/.test(document.body.textContent)`, 10000);
  await v.go(`${base}/fr/journal/${slug}`);
  check(await v.ev(`document.querySelector('h1')?.textContent === "Un couloir, un miroir ${run}"`), `${tag} site: the new title shows at once`);

  // ---- hidden again: gone from the site and the sitemap
  await s.go(`${base}/admin/journal`);
  await s.click(`[data-article="${slug}"] [data-to="hidden"]`);
  check(await s.wait(`document.querySelector('[data-article="${slug}"]')?.dataset.status === "hidden"`), `${tag} list: hidden`);
  check(await status(`${base}/fr/journal/${slug}`) === 404, `${tag} site: a hidden article is gone`);
  check(!(await sitemap()).includes(slug), `${tag} sitemap: gone`);

  // ---- the first articles still read the same
  await v.go(`${base}/fr/journal/hauteur-miroir-salle-de-bain`);
  check(await v.ev(`document.querySelectorAll('.prose h2').length >= 3 && /hauteur/i.test(document.querySelector('h1').textContent)`), `${tag} site: the first articles still read well`);
  s.close(); v.close();
} finally {
  // nothing of this run stays on the site
  await svc.from("journal_articles").delete().in("slug", [slug, dbSlug, `x-${run}`]);
}
await sleep(100);
process.exit(done() ? 1 : 0);

// CON-424: the owner picks the home page's film in Réglages, "Page d'accueil". The films are listed
// with a player and the live one marked; pressing play picks nothing; saving puts the other film on
// the home page for the next visitor, in fr and en, and saving again brings the first one back. A
// manager has no such tab. The choice is put back as it was at the end.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/hero-choice.mjs http://localhost:3112 390 844
// SHOTS_DIR=<folder> keeps screenshots.
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const before = ok(await svc.from("business_facts").select("hero_film").eq("id", 1).single()).hero_film;

// v5 is "/hero/film-16x9…", v7 "/hero/film-v7-16x9…"; upright screens share one cut until v7 has its own
const WIDE = { v7: "film-v7-16x9", v5: "film-16x9" };
/** the film the home page gives a wide screen: read from its still, which is the film's first frame */
async function onSite(lang) {
  const html = await (await fetch(`${base}/${lang}`)).text();
  return Object.keys(WIDE).filter((id) => new RegExp(`hero%2F${WIDE[id]}\\.webp`).test(html)).join("+");
}
const siteShows = async (id) => (await onSite("fr")) === id && (await onSite("en")) === id;

const LIVE = "document.querySelector('[data-film-card]:has(input:checked)')?.dataset.filmCard";
const SAVE = "document.querySelector('[data-save]')";
async function pick(b, id) {
  await b.ev(`document.querySelector('[data-film-card="${id}"] input').click(); true`);
  check(await b.wait(`!${SAVE}.disabled`), `${tag}: picking ${id} opens the save button`);
  await b.click("[data-save]");
  check(await b.wait(`${SAVE}.disabled && !!document.querySelector('[data-savebar] [role=status], [data-savebar] [role=alert]') && /C'est fait|Done/.test(document.querySelector('[data-savebar]').innerText)`, 10000), `${tag}: says ${id} is on the site`);
  check(await siteShows(id), `${tag}: the home page plays ${id}, in fr and en (${await onSite("fr")}, ${await onSite("en")})`);
}

const b = await open(w, h);
try {
  await loginAs(b, base, team.owner);
  await b.go(`${base}/admin/settings/home`);
  check(await b.wait("document.querySelectorAll('[data-film-card] video').length === 2"), `${tag}: both films are listed, each with its player`);
  const start = await b.ev(LIVE);
  const other = start === "v7" ? "v5" : "v7";
  check(await siteShows(start) && await b.ev(`${SAVE}.disabled`), `${tag}: the film on the site (${start}) is ticked, nothing to save yet`);
  const fits = await b.ev("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-film-card] label')].every((l) => l.getBoundingClientRect().height >= 44)");
  check(fits, `${tag}: fits the screen, each choice is 44 px or more`);
  await b.ev(`document.querySelector('[data-film-card="${other}"] video').play().then(() => true)`);
  check(await b.wait(`document.querySelector('[data-film-card="${other}"] video').currentTime > 0.3`) && (await b.ev(LIVE)) === start, `${tag}: a film can be watched before choosing, and watching picks nothing`);
  if (shots) await b.shot(`${shots}/hero-choice-${w}.png`);
  await pick(b, other);
  if (shots) await b.shot(`${shots}/hero-choice-saved-${w}.png`);
  await pick(b, start);
  const errors = b.errors.filter((e) => !/_vercel/.test(e));
  check(errors.length === 0, `${tag}: no script errors${errors.length ? ` (${errors[0]})` : ""}`);

  const m = await open(w, h);
  await loginAs(m, base, team.manager);
  await m.go(`${base}/admin/settings`);
  await m.wait("!!document.querySelector('a[href=\"/admin/settings/automations\"]')");
  check(await m.ev("!document.querySelector('a[href=\"/admin/settings/home\"]')"), `${tag}: a manager has no such tab`);
  m.close();
} finally {
  await svc.from("business_facts").update({ hero_film: before }).eq("id", 1);
  b.close();
}
process.exit(done() ? 1 : 0);

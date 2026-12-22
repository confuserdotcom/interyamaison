// CON-388: the next free atelier slot. A manager sets a week in Réglages boutique; a made-to-order
// product page says "Prochain départ en fabrication : semaine du …" right under the lead time, in fr
// and en, and the checkout says it only when the cart holds a made-to-order piece. "Cette semaine" says this week;
// "Ne rien afficher" takes it off the site; a date not updated for 14 days is shown as hidden in the
// admin. The settings are put back as they were at the end.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/next-slot.mjs http://localhost:3112 390 844
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const shot = (b, name) => (shots ? b.shot(`${shots}/next-slot-${name}-${w}.png`) : null);

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const before = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data;

const PRODUCT = "miroir-organique-laiton"; // made to order in the seed
// a Thursday four weeks ahead, as YYYY-MM-DD; the site names its Monday
const ahead = new Date(Date.now() + 28 * 86_400_000);
ahead.setUTCDate(ahead.getUTCDate() + ((4 - ahead.getUTCDay() + 7) % 7));
const day = ahead.toISOString().slice(0, 10);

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

const noteOn = async (b, path) => {
  await b.go(`${base}${path}`);
  await b.wait("document.readyState === 'complete'");
  return b.ev("document.querySelector('[data-next-slot]')?.textContent ?? null");
};

try {
  const m = await login(team.manager);
  await m.go(`${base}/admin/boutique`);
  check(await m.wait("!!document.querySelector('[data-slot-form]')"), `${tag} admin: the slot card is on Réglages boutique`);
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} admin: no sideways scroll`);
  if (w < 600) {
    const small = await m.ev(`[...document.querySelectorAll('[data-slot-form] button, [data-slot-form] input')].filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent || e.name)`);
    check(small.length === 0, `${tag} admin: slot controls are 44px tall (${small.join(", ")})`);
  }

  // a later week
  await m.ev(`(() => { const i = document.querySelector('[data-slot-form] input[name=week]'); i.value = ${JSON.stringify(day)}; return true; })()`);
  await m.click("[data-slot-save]");
  check(await m.wait("/Enregistré|Saved/.test(document.querySelector('[data-slot-form]').innerText)", 10000), `${tag} admin: saved`);
  check(await m.wait("/semaine du|week of/.test(document.querySelector('[data-slot-status]').innerText)", 8000), `${tag} admin: says what the site shows`);
  check(await m.ev("/Mis à jour le|Updated/.test(document.querySelector('[data-slot-status]').innerText)"), `${tag} admin: says when it was updated`);
  await shot(m, "admin");

  const b = await open(w, h);
  const fr = await noteOn(b, `/fr/produit/${PRODUCT}`);
  check(/^Prochain départ en fabrication : semaine du \d{1,2} \S+( \d{4})?\.$/.test(fr ?? ""), `${tag} fr product: "${fr}"`);
  // reads as the line after the lead time: same size, close under it
  const near = await b.ev(`(() => { const n = document.querySelector('[data-next-slot]'), l = [...document.querySelectorAll('.buybox .buy-note')].pop();
    const a = l.getBoundingClientRect(), c = n.getBoundingClientRect();
    return c.top - a.bottom >= 0 && c.top - a.bottom <= 16 && getComputedStyle(n).fontSize === getComputedStyle(l).fontSize; })()`);
  check(near, `${tag} fr product: right under the lead time, same size`);
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} fr product: no sideways scroll`);
  await b.ev("document.querySelector('[data-next-slot]').scrollIntoView({ block: 'center' })");
  await shot(b, "product-fr");
  const en = await noteOn(b, `/en/produit/${PRODUCT}`);
  check(/^Next start in the workshop: week of \d{1,2} \S+( \d{4})?\.$/.test(en ?? ""), `${tag} en product: "${en}"`);
  await b.ev("document.querySelector('[data-next-slot]')?.scrollIntoView({ block: 'center' })");
  await shot(b, "product-en");
  // the checkout says it only for a cart holding a made-to-order piece
  await b.ev("localStorage.removeItem('interya-cart-v1'), true");
  check(await noteOn(b, "/fr/commande") === null, `${tag} fr checkout: nothing on an empty cart`);
  const add = async (slug) => {
    await b.go(`${base}/fr/produit/${slug}`);
    await b.wait("!!document.querySelector('.buy-add')");
    await b.click(".buy-add");
    await b.wait("!!localStorage.getItem('interya-cart-v1')");
  };
  await add("tableau-arbre-or"); // in stock in the seed
  const coStock = await noteOn(b, "/fr/commande");
  check(await b.ev("!!document.querySelector('form')") && coStock === null, `${tag} fr checkout: nothing for a cart of in-stock pieces ("${coStock}")`);
  await add(PRODUCT);
  const co = await noteOn(b, "/fr/commande");
  check(/^Pièces sur commande : prochain départ en fabrication semaine du /.test(co ?? ""), `${tag} fr checkout with a made-to-order piece: "${co}"`);
  const apart = await b.ev(`(() => { const n = document.querySelector('[data-next-slot]').getBoundingClientRect(), s = document.querySelector('.co-steps')?.getBoundingClientRect();
    return !s || s.top - n.bottom >= 20; })()`);
  check(apart, `${tag} fr checkout: the line stands clear of the step bar`);
  await shot(b, "checkout-fr");
  const coEn = await noteOn(b, "/en/commande");
  check(/^Made-to-order pieces: next start in the workshop week of /.test(coEn ?? ""), `${tag} en checkout: "${coEn}"`);

  // this week
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-slot-now]')");
  await m.click("[data-slot-now]");
  check(await m.wait("/cette semaine|this week/.test(document.querySelector('[data-slot-status]').innerText)", 10000), `${tag} admin: "Cette semaine" is saved`);
  check(await noteOn(b, `/fr/produit/${PRODUCT}`) === "Prochain départ en fabrication : cette semaine.", `${tag} fr product: this week`);

  // stale: 15 days without an update hides it (the admin reads the row as it is)
  const now = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data;
  ok(await svc.from("shop_settings").update({ data: { ...now, slot: { ...now.slot, setAt: new Date(Date.now() - 15 * 86_400_000).toISOString() } } }).eq("id", 1).select("id"));
  await m.go(`${base}/admin/boutique`);
  check(await m.wait("/14 jours|14 days/.test(document.querySelector('[data-slot-status]')?.innerText ?? '')"), `${tag} admin: a slot not updated for 14 days says it is hidden`);

  // nothing
  await m.click("[data-slot-clear]");
  check(await m.wait("/Rien n’est affiché|Nothing shows/.test(document.querySelector('[data-slot-status]').innerText)", 10000), `${tag} admin: cleared`);
  check(await noteOn(b, `/fr/produit/${PRODUCT}`) === null, `${tag} fr product: nothing when cleared`);
  check(await noteOn(b, "/fr/commande") === null, `${tag} fr checkout: nothing when cleared, made-to-order piece in the cart`);
  b.close();
  m.close();
} finally {
  // back as it was, and the site's cached settings with it
  await svc.from("shop_settings").update({ data: before }).eq("id", 1);
  const m = await login(team.manager);
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-shop-save]')");
  await m.click("[data-shop-save]");
  await m.wait("/Enregistré|Saved/.test(document.body.innerText)", 10000);
  m.close();
}
process.exit(done() ? 1 : 0);

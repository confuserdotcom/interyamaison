// CON-137: a product's 3D setting is set in the studio, never copied by hand. Against a local build with a local database:
//   npm run e2e:product-3d   (or: npm run db:seed-users && node scripts/e2e/product-3d.mjs http://localhost:3112 1440 900)
// On a mirror's page the setting reads in plain words; "Régler en 3D" opens the studio in a sheet
// (no shop menu or footer inside), on the saved piece; a change there and "Garder ce réglage"
// update the line and the stored address (without the visit's context); saving keeps it. The kinds
// read as words, the room boxes are big enough to tap, and nothing scrolls sideways. CON-169: an option
// the 3D view does not draw is warned about on save and said under "See it in 3D", in fr and en.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };

const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
if (team.manager.totpSecret) {
  await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
  await m.click("[data-verify]");
  await m.wait("location.pathname === '/admin'");
}

// a mirror with a 3D setting; the catalogue is imported first if the database has none
let rows = ok(await svc.from("products").select("id, slug, data"));
if (!rows.length) {
  await m.go(`${base}/admin/produits`);
  await m.wait("!!document.querySelector('[data-catalogue-empty]')", 15000);
  await m.click("[data-catalogue-empty] button");
  await m.wait("!!document.querySelector('[data-product]')", 15000);
  rows = ok(await svc.from("products").select("id, slug, data"));
}
const mirror = rows.find((r) => r.data.config?.type === "mirror");
if (!mirror) throw new Error("no mirror with a 3D setting in the catalogue");
const NEW = "r=living&s=round&w=80&h=80&f=none&l=back";

try {
  await m.go(`${base}/admin/produits/${mirror.slug}`);
  await m.wait("!!document.querySelector('[data-config3d-line]')", 15000);

  const kinds = await m.ev("[...document.querySelectorAll('#config_type option')].map((o) => o.textContent)");
  check(kinds.join("|") === "Pas en 3D|Miroir|Néon LED|Tableau|Habillage bois|Papier peint", `${tag} the kinds read as words (${kinds.join(", ")})`);
  const line = await m.ev("document.querySelector('[data-config3d-line]').textContent");
  check(/cm/.test(line) && !/=/.test(line), `${tag} the saved setting reads in plain words ("${line}")`);
  check(await m.ev("!document.querySelector('.config3d-advanced').open"), `${tag} the address sits folded under "Avancé"`);

  const small = await m.ev(`[...document.querySelectorAll("[data-rooms] label, [data-config3d-open], .config3d-advanced > summary")]
    .filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => e.textContent.trim().slice(0, 24))`);
  // the house rule (AGENTS.md): 44 px on a phone; on a desk the kit's 36 px tick box, as every admin page (CON-170)
  check(small.length === 0, `${tag} room boxes, the 3D button and the fold are big enough to tap (${small.join(", ")})`);
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} no sideways scroll`);
  await m.ev("document.querySelector('[data-config3d]').closest('section').scrollIntoView({ block: 'center' })");
  await m.shot(`${process.env.SHOTS ?? "/tmp"}/con-137-form-${w}.png`);

  // the studio, in a sheet, on the saved piece
  await m.click("[data-config3d-open]");
  check(await m.wait("!!document.querySelector('[data-config3d-frame]')?.contentDocument?.querySelector('.studio')", 20000), `${tag} "Régler en 3D" opens the studio`);
  await m.wait("document.querySelector('[data-config3d-frame]').contentDocument.documentElement.dataset.framed === ''", 5000);
  check(await m.ev("(() => { const d = document.querySelector('[data-config3d-frame]').contentDocument; return [...d.querySelectorAll('.site-header, .site-footer, .studio-bar')].every((e) => !e.offsetParent); })()"), `${tag} no shop menu, footer or order bar inside the sheet`);
  // measured once the sheet has finished opening: it grows into place (CON-348), and half-way there
  // the button is 30 px tall (CON-354). Its box must stay the same over 300 ms.
  const box = "JSON.stringify(document.querySelector('[data-config3d-keep]')?.getBoundingClientRect())";
  for (let t = 0, was = ""; t < 5000; t += 150) { const now = await m.ev(box); if (now === was) break; was = now; await sleep(150); }
  const keepBtn = await m.ev("(() => { const r = document.querySelector('[data-config3d-keep]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height >= (innerWidth < 768 ? 44 : 32); })()");
  check(keepBtn, `${tag} "Garder ce réglage" is in view and big enough to tap, without scrolling the sheet`);
  const saved = mirror.data.config.query;
  const opened = await m.ev("document.querySelector('[data-config3d-frame]').contentWindow.location.search");
  check(new URLSearchParams(saved).get("s") === new URLSearchParams(opened).get("s"), `${tag} the studio opens on the saved shape (${opened})`);
  await m.still({ max: 6000 });
  await m.shot(`${process.env.SHOTS ?? "/tmp"}/con-137-sheet-${w}.png`);

  // the studio writes each change into its address; keep it
  await m.ev(`document.querySelector('[data-config3d-frame]').contentWindow.history.replaceState(null, "", "?${NEW}&from=${mirror.slug}&v=1")`);
  await m.click("[data-config3d-keep]");
  await m.wait("!document.querySelector('[data-config3d-frame]')", 5000);
  const kept = await m.ev("document.querySelector('#config_query').value");
  check(kept === NEW, `${tag} "Garder ce réglage" stores the piece, not the visit (${kept})`);
  const after = await m.ev("document.querySelector('[data-config3d-line]').textContent");
  check(/^Ronde, 80 cm de diamètre/.test(after), `${tag} the line says what was kept ("${after}")`);

  // saved with the product
  await m.click("[data-product-save]");
  check(await m.wait("/Enregistré/.test(document.body.innerText)", 15000), `${tag} the product saves`);
  const stored = ok(await svc.from("products").select("data").eq("id", mirror.id).single()).data.config;
  check(stored?.type === "mirror" && stored?.query === NEW, `${tag} the database holds the new setting (${JSON.stringify(stored)})`);

  // CON-169: an option that changes the look but has no studio setting. The editor warns as it is typed,
  // the product page says it next to "See it in 3D"; both are saved through the page, so the shop's cache
  // follows each step. (CON-170: the option is added as a block, no longer typed as text.)
  await m.click("[data-add=option]");
  await m.click("[data-preset=blank]");
  await m.wait("document.activeElement?.matches('[data-option-fr]')", 3000);
  await m.ev(`(() => { const f = document.activeElement.closest('[data-option]'); f.dataset.t = 'edge'; f.querySelector('[data-option-en]').dataset.t = 'edge-en';
    f.querySelectorAll('[data-choice-fr]').forEach((e, i) => { e.dataset.t = 'c' + i; }); })()`);
  check(!(await m.ev("!!document.querySelector('[data-unseen-3d]')")), `${tag} an option with no name yet does not warn`);
  await m.fill("[data-t=edge] [data-option-fr]", "Bordure");
  await m.fill("[data-t=edge-en]", "Edge");
  await m.fill("[data-t=c0]", "Polie");
  await m.fill("[data-t=c1]", "Brute");
  check(await m.wait("!!document.querySelector('[data-unseen-3d] .alert-warn')", 3000), `${tag} the page warns, before saving, about the option the 3D view does not draw`);
  const warn = await m.ev("document.querySelector('[data-unseen-3d]')?.textContent ?? ''");
  check(/Le 3D ne montre pas : Bordure\./.test(warn), `${tag} the warning names it ("${warn}")`);
  await m.click("[data-product-save]");
  check(await m.wait("!document.querySelector('[data-product-save]')", 15000), `${tag} it saves, with no price to confirm`);
  check(await m.ev("!!document.querySelector('[data-unseen-3d]')"), `${tag} the warning stays once saved`);
  const pageLine = async (lang) => {
    await m.go(`${base}/${lang}/produit/${mirror.slug}`);
    await m.wait("!!document.querySelector('.buy-links')", 15000);
    return m.ev("document.querySelector('.buy-unseen-3d')?.textContent ?? ''");
  };
  check((await pageLine("fr")) === "Le 3D ne montre pas : bordure.", `${tag} fr product page: the line under "Voir en 3D"`);
  check(await m.ev("document.querySelector('a[aria-describedby=buy-unseen-3d]')?.href.includes('/configurateur?')"), `${tag} the 3D link is described by the line`);
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} no sideways scroll on the product page`);
  await m.ev("document.querySelector('.buy-links').scrollIntoView({ block: 'center', behavior: 'instant' })");
  await m.shot(`${process.env.SHOTS ?? "/tmp"}/con-169-product-${w}.png`);
  check((await pageLine("en")) === "The 3D view does not show: edge.", `${tag} en product page: the line under "See it in 3D"`);

  // back as it was, through the page: no warning, no line
  await m.go(`${base}/admin/produits/${mirror.slug}`);
  await m.wait("!!document.querySelector('[data-options-editor]')", 15000);
  await m.ev("[...document.querySelectorAll('[data-option]')].find((f) => f.querySelector('[data-option-fr]').value === 'Bordure').dataset.t = 'gone'");
  await m.click("[data-t=gone] [data-option-remove]");
  check(await m.wait("!document.querySelector('[data-unseen-3d]')", 3000), `${tag} with every option drawn, the page does not warn`);
  await m.click("[data-product-save]");
  check(await m.wait("!document.querySelector('[data-product-save]')", 15000), `${tag} the removal saves`);
  check((await pageLine("fr")) === "", `${tag} with every option drawn, the product page says nothing more`);
  await m.go(`${base}/admin/produits/${mirror.slug}`);
  await m.wait("!!document.querySelector('[data-config3d-line]')", 15000);

  // "Pas en 3D" hides the line and the fold
  await m.ev("(() => { const s = document.querySelector('#config_type'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, ''); s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  check(await m.wait("!document.querySelector('[data-config3d-line]') && document.querySelector('.config3d-advanced').hidden", 3000), `${tag} "Pas en 3D" hides the setting`);
} finally {
  // leave the product as it was
  ok(await svc.from("products").update({ data: mirror.data }).eq("id", mirror.id).select("id"));
  m.close();
}

process.exit(done() ? 1 : 0);

// Phase 11: configurator choices the atelier switches off. A manager unticks a frame and a shape in
// Réglages boutique; the configurator no longer offers them, and a shared link that names them moves
// to the first choice still on. Everything is switched back on at the end.
// Local build, local database:
//   npm run db:seed-users && node scripts/e2e/options.mjs http://localhost:3187 390 844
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
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const before = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data;

const screen = async (b, name, scope) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} input:not([type=hidden])`)})]
    .filter((e) => e.offsetParent).map((e) => [e, e.type === "checkbox" || e.type === "radio" ? e.closest("label") ?? e : e])
    .filter(([, t]) => t.getBoundingClientRect().height < 44).map(([e]) => (e.closest("label")?.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  // 44px is the rule for fingers; the admin's rows are closer together on a desktop
  if (w < 600) check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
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

// the labels a radio group offers in the studio, and the one picked
const chips = (b, name) => b.ev(`[...document.querySelectorAll('input[name=${name}]')].map((i) => (i.checked ? "*" : "") + i.closest("label").textContent.trim())`);
const studio = async (b, query) => {
  await b.go(`${base}/fr/configurateur${query}`);
  await b.wait("document.querySelectorAll('input[name=frame]').length > 0", 20000);
  await sleep(800);
};

try {
  const m = await login(team.manager);
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-options]')");
  check(await m.ev("document.querySelectorAll('[data-options] input[type=checkbox]').length") === 12 + 5 + 3 + 4, `${tag} admin: one switch per shape, frame, glass and light`);
  check(await m.ev("[...document.querySelectorAll('[data-options] input[type=checkbox]')].every((i) => i.checked)"), `${tag} admin: everything starts on`);
  await screen(m, "admin options", "[data-options]");

  // every glass off: refused
  for (const g of ["clear", "bronze", "smoked"]) await m.click(`[data-options] input[name=on_glass_${g}]`);
  await m.click("[data-shop-save]");
  check(await m.wait("/au moins un choix/.test(document.body.innerText)", 10000), `${tag} admin: switching off a whole group is refused`);
  check(JSON.stringify(ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data.off ?? null) === JSON.stringify(before.off ?? null), `${tag} admin: nothing saved`);

  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-options]')");
  await m.click("[data-options] input[name=on_frame_brass]");
  await m.click("[data-options] input[name=on_shape_arch]");
  // the wood section's own switches (CON-451)
  check(await m.ev("[...document.querySelectorAll('[data-options-wall] input[type=checkbox]')].length > 60 && [...document.querySelectorAll('[data-options-wall] input[type=checkbox]')].every((i) => i.checked)"), `${tag} admin: one switch per wood choice, all on`);
  await screen(m, "admin wood options", "[data-options-wall]");
  await m.click("[data-options-wall] input[name=on_wallWork_cuisine]");
  await m.click("[data-options-wall] input[name=on_wallPanel_slats]");
  await m.click("[data-options-wall] input[name=on_wallWood_walnut]");
  await m.click("[data-shop-save]");
  check(await m.wait("/Enregistré/.test(document.body.innerText)", 10000), `${tag} admin: saved`);
  const off = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data.off;
  check(["shape", "frame", "glass", "led"].map((g) => (off?.[g] ?? []).join()).join("|") === "arch|brass||", `${tag} admin: what is off is stored (${JSON.stringify(off)})`);
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-options]')");
  check(await m.ev("!document.querySelector('[data-options] input[name=on_frame_brass]').checked && document.querySelector('[data-options] input[name=on_frame_oak]').checked"), `${tag} admin: the form shows it after a reload`);
  m.close();

  const b = await open(w, h);
  await studio(b, "");
  const frames = await chips(b, "frame"), shapes = await chips(b, "shape");
  check(!frames.some((x) => /Laiton/.test(x)) && frames.length === 4, `${tag} studio: the brass frame is not offered (${frames})`);
  check(!shapes.some((x) => /Arche/.test(x)) && shapes.length === 11, `${tag} studio: the arch is not offered (${shapes})`);
  check(frames.includes("*Chêne clair") && shapes.includes("*Ronde"), `${tag} studio: the defaults move to the first choice on (${frames.find((x) => x[0] === "*")}, ${shapes.find((x) => x[0] === "*")})`);

  // the wood section, on the home and woodwork pages: what is off is nowhere, and the wall opens on something else
  for (const path of ["/fr", "/fr/catalogue/bois"]) {
    await b.go(`${base}${path}`);
    await b.wait("!!document.querySelector('.cp')", 15000);
    const wall = await b.ev(`(async () => {
      const ids = (n) => [...document.querySelectorAll('input[name="cp-' + n + '"]')].map((i) => i.value), out = { work: ids("work"), on: document.querySelector(".ws").dataset };
      const go = async (t) => { document.querySelector("#cp-tab-" + t).click(); await new Promise((r) => setTimeout(r, 150)); };
      await go("style"); out.panel = ids("panel"); await go("material"); out.wood = ids("wood");
      return { ...out, on: { panel: out.on.panel, wood: out.on.wood } };
    })()`);
    check(!wall.work.includes("cuisine") && wall.work.length === 11 && !wall.panel.includes("slats") && wall.panel.length === 8 && !wall.wood.includes("walnut") && wall.wood.length > 5, `${tag} ${path}: hidden wood choices are not offered (${wall.work.length} pieces, ${wall.panel.length} styles)`);
    check(wall.on.panel !== "slats" && wall.on.wood !== "walnut", `${tag} ${path}: the wall opens on a choice still on (${wall.on.panel}, ${wall.on.wood})`);
  }

  // a link shared before the switch: brass and arch
  await studio(b, "?s=arch&f=brass&g=bronze&w=70&h=140");
  const f2 = await chips(b, "frame"), s2 = await chips(b, "shape"), g2 = await chips(b, "glass");
  check(f2.includes("*Chêne clair") && s2.includes("*Ronde"), `${tag} studio: an old link moves off the switched-off choices`);
  check(g2.some((x) => x.startsWith("*") && /ronz/i.test(x)), `${tag} studio: the rest of the link is kept (${g2})`);
  check(await b.wait("/[?&]f=oak/.test(location.search) && /[?&]s=round/.test(location.search)", 5000), `${tag} studio: the link in the address bar follows`);
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} studio: no sideways scroll`);
  b.close();
} finally {
  // back as it was, and the site's cached settings with it
  await svc.from("shop_settings").update({ data: before }).eq("id", 1);
  const m = await login(team.manager);
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-options]')");
  await m.click("[data-shop-save]");
  await m.wait("/Enregistré/.test(document.body.innerText)", 10000);
  m.close();
}
const after = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data;
check(!after.off || Object.values(after.off).every((l) => !l.length), `${tag} reset: every choice is back on`);
process.exit(done() ? 1 : 0);

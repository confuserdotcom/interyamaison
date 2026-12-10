// Promotions admin (CON-80, ADR 0006): the owner plans a sale, sees what each piece will cost,
// is warned from 30 % off, is stopped above the cap the database holds, saves it as planned,
// finds it under "Programmées", and stops it again. Local Supabase only; rows it makes are removed.
//   node scripts/db/dev-root.mjs && node scripts/e2e/promotions-admin.mjs http://localhost:3112 1440 900
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const tag = `${w}px`;
const NAME = `E2E soldes ${w}`;
const { check, done } = checker();

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const mine = async () => ok(await svc.from("promotions").select("*").eq("name", NAME));
const clean = async () => { await svc.from("promotions").delete().eq("name", NAME); };

// a datetime-local input takes its value from React's own setter, as a person picking a date does
const setDate = (sel, v) => `(() => { const el = document.querySelector('${sel}');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '${v}');
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; })()`;
const value = async (b, v) => { await b.fill("[data-promo-value]", v, { clear: true }); await sleep(900); };

await clean();
const b = await open(w, h);
try {
  check(!(await loginAs(b, base)).startsWith("/admin/login"), `${tag}: dev root signs in`);
  await b.go(`${base}/admin/boutique/promotions`);
  check(await b.wait("!!document.querySelector('[data-promotions]')"), `${tag}: the Promotions page opens`);
  check(await b.ev("!!document.querySelector('[data-promo-cap]')"), `${tag}: the owner sees the discount cap`);
  check(await b.ev("!!document.querySelector('a[href=\"/admin/boutique/promotions\"]')"), `${tag}: the shop tabs and the menu link to Promotions`);

  await b.click("[data-promo-new]");
  check(await b.wait("!!document.querySelector('[data-promo-form]')"), `${tag}: Nouvelle promotion opens the form`);
  await b.fill("[data-promo-name]", NAME);
  await b.click("[data-promo-scope=categories]");
  check(await b.wait("!!document.querySelector('[data-promo-category]')"), `${tag}: families can be picked`);
  await b.click("[data-promo-category=miroirs]");
  await b.click("[data-promo-kind=percent]");

  await value(b, "20");
  check(await b.wait("document.querySelectorAll('[data-promo-preview] tbody tr').length >= 1"), `${tag}: the preview prices the mirrors`);
  check(await b.ev("!document.querySelector('[data-promo-warn]') && !document.querySelector('[data-promo-over-cap]')"), `${tag}: 20 % neither warns nor blocks`);
  await value(b, "35");
  check(await b.wait("!!document.querySelector('[data-promo-warn]')"), `${tag}: 35 % warns`);
  await value(b, "60");
  check(await b.wait("!!document.querySelector('[data-promo-over-cap]')"), `${tag}: 60 % is over the owner's cap and says so`);
  await b.ev(setDate("[data-promo-start]", "2030-07-01T10:00"));
  await b.ev(setDate("[data-promo-end]", "2030-07-15T10:00"));
  await b.click("[data-promo-save]");
  await sleep(1500);
  check((await mine()).length === 0, `${tag}: a promotion over the cap is not saved`);

  if (phone) {
    const box = await b.ev("(() => { const r = document.querySelector('[data-promo-save]').getBoundingClientRect(); return { h: r.height }; })()");
    check(box.h >= 44, `${tag}: the save button is 44 px or taller (${Math.round(box.h)} px)`);
    check(await b.ev("(() => { const r = document.querySelector('[data-promo-category=miroirs]').closest('label').getBoundingClientRect(); return r.height >= 44; })()"), `${tag}: a family row is 44 px or taller`);
  }

  await value(b, "20");
  await b.click("[data-promo-save]");
  let rows = [];
  for (let i = 0; i < 40 && !rows.length; i++) { rows = await mine(); if (!rows.length) await sleep(250); }
  const row = rows[0];
  check(!!row && row.value === 20 && row.kind === "percent" && row.active, `${tag}: 20 % is saved and switched on`);
  check(row?.scope === "categories" && row.categories.join() === "miroirs", `${tag}: it covers mirrors only`);
  // the stored moment reads back as 10:00 in Oujda (the zone's offset that day comes from the time zone data, not from this test)
  const oujda = row && new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", dateStyle: "short", timeStyle: "short" }).format(new Date(row.starts_at));
  check(oujda === "2030-07-01 10:00", `${tag}: the start is kept in Oujda's time (${row?.starts_at}, ${oujda} in Oujda)`);

  await b.go(`${base}/admin/boutique/promotions`);
  await b.click("[data-promo-tab=scheduled]");
  check(await b.wait(`!!document.querySelector('[data-promo-row="${row?.id}"]')`), `${tag}: it is listed under Programmées`);
  await b.click(`[data-promo-row="${row?.id}"] [data-promo-stop]`);
  check(await b.wait("!!document.querySelector('[data-promo-stop-confirm]')"), `${tag}: stopping asks first`);
  await b.click("[data-promo-stop-confirm]");
  let off = false;
  for (let i = 0; i < 40 && !off; i++) { off = (await mine())[0]?.active === false; if (!off) await sleep(250); }
  check(off, `${tag}: Arrêter switches it off`);
  const logged = ok(await svc.from("activity").select("id").eq("row_id", row?.id ?? "").limit(5));
  check(logged.length >= 2, `${tag}: creating and stopping are in the history (${logged.length})`);

  check(await b.ev("document.documentElement.scrollWidth <= window.innerWidth"), `${tag}: no sideways scroll`);
} finally {
  await clean();
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
await sleep(100);
process.exit(done() ? 1 : 0);

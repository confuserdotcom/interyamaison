// Price editor (CON-78): raise a family by a percentage, see the examples move, review in a dialog,
// publish, undo from the toast, and find the sets in the history. Local Supabase only.
//   node scripts/db/dev-root.mjs && node scripts/e2e/prices.mjs http://localhost:3112 1440 900
import { supabaseStatus } from "../db/local-status.mjs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const tag = `${w}px`;
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
const settings = async () => ok(await svc.from("shop_settings").select("data, version").eq("id", 1).single());
// the browser tests share this database: put the shop settings back as they were found
const original = (await settings()).data;
const glass = async () => (await settings()).data.rates?.mirror?.glassM2?.clear;

const b = await open(w, h);
try {
  check(signedIn(await loginAs(b, base)), `${tag}: dev root signs in`);
  await b.go(`${base}/admin/boutique/prix`);
  const opened = await b.wait("!!document.querySelector('[data-price-editor]')", 15000);
  check(opened, `${tag}: the Prices page opens`);
  // say where the browser is instead, so a failure on CI names its cause (CON-361)
  if (!opened) console.log(`  the browser is on ${await b.url()}: ${await b.ev("(document.querySelector('[role=alert]') ?? document.querySelector('h1') ?? document.body).innerText.trim().slice(0, 200)")}`);
  check(await b.wait("document.querySelectorAll('[data-example]').length >= 2"), `${tag}: example pieces are priced`);
  check(await b.ev("document.querySelector('[data-price-review]').disabled"), `${tag}: nothing to publish yet, the button waits`);

  const before = await b.ev("[...document.querySelectorAll('[data-example]')].map((e) => e.textContent)");
  // a percentage with a decimal is kept as typed, not snapped to a coarser step (3,3 stays 3,3)
  for (const typed of ["3,3", "3.3"]) {
    await b.fill("[data-price-pct]", typed, { clear: true });
    await b.ev("document.querySelector('[data-price-pct]').blur()");
    await sleep(100);
    const shown = await b.ev("document.querySelector('[data-price-pct]').value");
    check(shown === "3,3", `${tag}: typing ${typed} keeps 3,3 % (shows ${JSON.stringify(shown)})`);
  }
  await b.fill("[data-price-pct]", "10", { clear: true });
  await b.ev("document.querySelector('[data-price-pct]').blur()");
  check(await b.wait("!document.querySelector('[data-price-review]').disabled"), `${tag}: a percentage enables the review`);
  check(await b.wait(`[...document.querySelectorAll('[data-example]')].map((e) => e.textContent).join() !== ${JSON.stringify(before.join())}`), `${tag}: the examples show the new prices`);
  check((await glass()) === (original.rates?.mirror?.glassM2?.clear), `${tag}: nothing is live before publishing`);

  // the % typed for mirrors stays with mirrors: another tab starts empty and the count of changes does not grow
  const count = await b.ev("document.querySelector('[data-price-review]').parentElement.textContent");
  await b.click("[data-price-tab=neon]");
  check(await b.wait("document.querySelector('[data-price-pct]')?.value === ''"), `${tag}: the neon tab starts with no percentage`);
  check((await b.ev("document.querySelector('[data-price-review]').parentElement.textContent")) === count, `${tag}: switching tab does not move the % to neons (${count})`);
  await b.click("[data-price-tab=mirror]");
  check(await b.wait("!!document.querySelector('[data-price-pct]')"), `${tag}: back on mirrors`);

  if (phone) {
    const box = await b.ev("(() => { const r = document.querySelector('[data-price-review]').getBoundingClientRect(); return { h: r.height, bottom: r.bottom }; })()");
    check(box.h >= 44 && box.bottom <= h, `${tag}: the publish button is 44 px or taller and on screen (${Math.round(box.h)} px)`);
    check(await b.ev("document.documentElement.scrollWidth <= window.innerWidth"), `${tag}: no sideways scroll`);
  }

  await b.click("[data-price-review]");
  check(await b.wait("!!document.querySelector('[role=alertdialog]')"), `${tag}: the review opens as a dialog`);
  check((await b.ev("document.querySelectorAll('[data-price-dialog-examples] li').length")) === 3, `${tag}: it shows three pieces before and after`);
  check(await b.ev("/devis déjà envoyés/.test(document.querySelector('[role=alertdialog]').textContent)"), `${tag}: it says sent quotes keep their price`);
  await b.key("Escape");
  check(await b.wait("!document.querySelector('[role=alertdialog]')"), `${tag}: Escape cancels`);
  check((await glass()) === (original.rates?.mirror?.glassM2?.clear), `${tag}: cancelling changes nothing`);

  await b.click("[data-price-review]");
  await b.wait("!!document.querySelector('[data-price-publish]')");
  await b.click("[data-price-publish]");
  check(await b.wait("/Prix mis en ligne/.test(document.body.innerText)"), `${tag}: publishing says so`);
  const live = await glass();
  const was = original.rates?.mirror?.glassM2?.clear ?? 950;
  check(live > was && live % 10 === 0, `${tag}: the glass rate went up and is a multiple of 10 (${was} to ${live})`);
  const set = ok(await svc.from("shop_rate_sets").select("*").order("created_at", { ascending: false }).limit(1).single());
  check(set.rates.mirror.glassM2.clear === live && !!set.created_by, `${tag}: the set is kept with its author`);
  check((await settings()).data.rates.neon.base === (original.rates?.neon?.base ?? 450), `${tag}: another family did not move`);
  const rgb = await settings();
  check(rgb.data.rates.mirror.bevelPct === (original.rates?.mirror?.bevelPct ?? 0.12), `${tag}: a percentage surcharge did not move`);

  // undo from the toast
  const undone = await b.wait(`(() => { const t = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Annuler'); if (t) t.click(); return !!t; })()`);
  check(undone, `${tag}: the toast offers Annuler`);
  for (let i = 0; i < 40 && (await glass()) !== was; i++) await sleep(250);
  check((await glass()) === was, `${tag}: Annuler puts the old prices back`);

  await b.go(`${base}/admin/boutique/prix`);
  check(await b.wait("document.querySelectorAll('[data-price-restore]').length >= 1"), `${tag}: the history lists older sets to restore`);

  check(!!(await b.ev("!!document.querySelector('a[href=\"/admin/boutique/prix\"]')")), `${tag}: the shop tabs link to Prix`);
} finally {
  // put everything back, as found (history rows stay: they are append-only)
  await svc.from("shop_settings").update({ data: original }).eq("id", 1);
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
await sleep(100);
process.exit(done() ? 1 : 0);

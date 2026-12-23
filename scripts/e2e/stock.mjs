// Phase 6a: stock of materials. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/stock.mjs http://localhost:3141 390 844
// The manager adds glass (under its minimum, so the home page warns) and a brass profile
// with a supplier; staff receive and count from the phone; accepting a quote reserves the
// mirror's glass and frame; the cut step uses them; the manager sees cost and margin.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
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
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// earlier runs leave clear glass and brass profiles in use: archive them so this run's match
ok(await svc.from("materials").update({ active: false }).eq("active", true).in("kind", ["glass", "frame"]).in("variant", ["clear", "brass"]));
// and every mount and box: the demo data has both (e2e:overflow leaves it loaded), and this run
// counts on neither being in stock (CON-235)
ok(await svc.from("materials").update({ active: false }).eq("active", true).in("kind", ["mount", "packaging"]));
// and the screws an earlier run added by hand (one plain fixing may be active at a time)
ok(await svc.from("materials").update({ active: false }).eq("active", true).eq("kind", "fixing").is("variant", null).like("name", "Vis inox %"));
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button:not(.link-btn), ${scope} a.btn, ${scope} .chip, ${scope} input:not([type=hidden]), ${scope} select, ${scope} textarea`)})]
    .filter((e) => e.offsetParent).map((e) => e.type === "checkbox" && e.closest("label") ? e.closest("label") : e).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const setValue = (b, sel, v) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const text = (b, sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`);
const login = async (b, who) => {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', who.email);
  await b.fill('input[name="password"]', who.password);
  await b.click("[data-login]");
  await b.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await b.fill('input[name="code"]', await freshCode(who.totpSecret));
    await b.click("[data-verify]");
    await b.wait("location.pathname === '/admin'");
  }
  // say so here: a failed sign-in otherwise shows up later as "no element …" on a page it never reached (CON-238)
  const where = await b.ev("location.pathname");
  if (/^\/admin\/(login|mfa)/.test(where)) throw new Error(`sign-in failed for ${who.email}: still on ${where}`);
};

// ---- the manager: a supplier, then clear glass (below its minimum) and a brass profile
const m = await open(w, h);
await login(m, team.manager);
await m.go(`${base}/admin/stock/suppliers`);
// CON-75: adding and editing happen in a sheet, not in forms open on the page
check(!(await m.ev("!!document.querySelector('[data-supplier-form]')")), `${tag} suppliers: no form open on the page`);
await m.click('[data-supplier-edit="new"]');
await m.wait('!!document.querySelector(\'[data-supplier-form="new"]\')');
await m.fill('[data-supplier-form="new"] [data-supplier-name]', `Miroiterie Oujda ${run}`);
await m.fill('[data-supplier-form="new"] [data-supplier-lead]', "7");
await screen(m, "new supplier sheet", '[role="dialog"]');
await m.click("[data-supplier-save]");
check(await m.wait("!document.querySelector('[data-supplier-form]')", 10000), `${tag} suppliers: the sheet closes after saving`);
// earlier runs leave suppliers behind: the search finds the new one, alone
await m.go(`${base}/admin/stock/suppliers?q=${encodeURIComponent(`Oujda ${run}`)}`);
check(await m.ev(`[...document.querySelectorAll('[data-supplier]')].map((e) => e.dataset.supplier).join() === 'Miroiterie Oujda ${run}'`), `${tag} suppliers: the supplier is added, and the search keeps only it`);
// edit in the sheet: the lead time changes
const supRow = `tr:has([data-supplier="Miroiterie Oujda ${run}"])`;
await m.click(`${supRow} [data-supplier-edit]`);
await m.wait("!!document.querySelector('[data-supplier-form] [data-supplier-lead]')");
await m.fill("[data-supplier-form] [data-supplier-lead]", "5");
await m.click("[data-supplier-save]");
check(await m.wait(`(document.querySelector(${JSON.stringify(supRow)})?.innerText ?? '').includes('5 jours')`, 10000), `${tag} suppliers: edited in the sheet, 5 days`);
await screen(m, "suppliers");

await m.go(`${base}/admin/stock`);
await m.click("[data-material-new]");
await m.wait("location.pathname === '/admin/stock/new'");
await screen(m, "new material");
await m.fill("[data-material-name]", `Verre clair 4 mm ${run}`);
await setValue(m, "[data-material-kind]", "glass");
await setValue(m, "[data-material-variant]", "clear");
await m.fill("[data-material-cost]", "180");
await m.fill("[data-material-min]", "5");
await m.fill("[data-material-hand]", "abc");
await m.click("[data-material-save]");
check(await m.wait(`(document.querySelector('[data-material-form]')?.innerText ?? '').includes("Écrivez ce qu'il y a en stock")`, 10000), `${tag} new material: a wrong quantity is named under its field`);
await m.fill("[data-material-hand]", "3,5");
await m.click("[data-material-save]");
check(await m.wait(`/^\\/admin\\/stock\\/[0-9a-f-]{36}$/.test(location.pathname)`, 10000), `${tag} new material: its page opens`);
const glassId = await m.ev("location.pathname.split('/').pop()");
check((await text(m, "[data-on-hand]")).includes("3,5 m²"), `${tag} material: 3,5 m² on the shelf`);
check(await m.ev("!!document.querySelector('[data-low-pill]')"), `${tag} material: under its minimum, flagged`);
check((await text(m, "[data-moves]")).includes("Stock de départ"), `${tag} material: the starting count is in the history`);

await m.go(`${base}/admin/stock/new`);
await m.fill("[data-material-name]", `Profilé laiton ${run}`);
await setValue(m, "[data-material-kind]", "frame");
check(await m.wait(`document.querySelector('[data-material-unit]').value === 'm'`), `${tag} new material: a frame profile is counted in metres`);
await setValue(m, "[data-material-variant]", "brass");
await m.fill("[data-material-cost]", "60");
await m.fill("[data-material-hand]", "30");
const supplier = await m.ev(`[...document.querySelectorAll('[data-material-supplier] option')].find((o) => o.textContent === 'Miroiterie Oujda ${run}')?.value`);
await setValue(m, "[data-material-supplier]", supplier);
await m.click("[data-material-save]");
check(await m.wait(`/^\\/admin\\/stock\\/[0-9a-f-]{36}$/.test(location.pathname)`, 10000), `${tag} new material: the profile is added`);
const frameId = await m.ev("location.pathname.split('/').pop()");

// a second clear glass would leave a mirror not knowing which to take
await m.go(`${base}/admin/stock/new`);
await m.fill("[data-material-name]", "Doublon");
await setValue(m, "[data-material-kind]", "glass");
await setValue(m, "[data-material-variant]", "clear");
await m.click("[data-material-save]");
check(await m.wait(`(document.querySelector('[data-material-form] .alert')?.innerText ?? '').includes('a déjà ce type et cette variante')`, 10000), `${tag} new material: a duplicate match is refused in words`);

await m.go(`${base}/admin`);
// stock ranks last, so on a full day its row is folded away: textContent reads it there, innerText does not
check(await m.ev(`[...document.querySelectorAll('[data-low-item]')].some((e) => e.textContent.includes('Verre clair 4 mm ${run}'))`), `${tag} home: the glass is listed under "Stock bas"`);

// the manager's stock list: the low glass heads it with its Order button; the "Sous le minimum" filter (through its old address) and the search find it
await m.go(`${base}/admin/stock`);
check(await m.ev(`document.querySelector('[data-material]')?.dataset.low === '1'`), `${tag} stock: low materials come first`);
check(await m.ev(`!!document.querySelector('tr:has([data-material="${glassId}"]) [data-order-low]')`), `${tag} stock: the low glass has an Order button`);
// these two wait: after the old link's redirect or a search, the list can still be coming in (CON-238)
await m.go(`${base}/admin/stock?tab=low`);
check(await m.wait(`[...document.querySelectorAll('[data-material]')].every((e) => e.dataset.low === '1') && !!document.querySelector('[data-material="${glassId}"]')`), `${tag} stock: the old low tab lists only low materials`);
await m.go(`${base}/admin/stock?q=${encodeURIComponent(`laiton ${run}`)}`);
check(await m.wait(`document.querySelectorAll('[data-material]').length === 1 && !!document.querySelector('[data-material="${frameId}"]')`), `${tag} stock: the search keeps only the match`);

// ---- staff, on the phone: receive glass, count the profile; no cost price, no edit form
const s = await open(w, h);
await login(s, team.staff);
await s.go(`${base}/admin/stock`);
check(!(await s.ev("!!document.querySelector('[data-material-new]')")), `${tag} stock: staff can't add materials`);
check(await s.ev(`!!document.querySelector('[data-material="${glassId}"][data-low]')`), `${tag} stock: the glass is marked low`);
await screen(s, "stock list");
// one button per row: the moves live in a sheet (CON-75)
check(await s.ev(`document.querySelectorAll('tr:has([data-material="${glassId}"]) button').length === 1`), `${tag} stock: one button on the row`);
check(!(await s.ev(`!!document.querySelector('tr:has([data-material="${glassId}"]) [data-order-low]')`)), `${tag} stock: staff see no Order button`);
await s.click(`tr:has([data-material="${glassId}"]) [data-move-open]`);
await s.wait(`!!document.querySelector('[data-move-for="${glassId}"][data-move-form="receive"]')`);
await s.fill(`[data-move-for="${glassId}"] [data-move-qty]`, "20");
await s.fill(`[data-move-for="${glassId}"] [data-move-reason]`, "BL 2231");
await screen(s, "receive sheet", '[role="dialog"]');
await s.click("[data-move-save]");
check(await s.wait(`(document.querySelector('tr:has([data-material="${glassId}"]) [data-available]')?.innerText ?? '').includes('23,5 m²')`, 10000), `${tag} stock: received, 23,5 m² free`);
check(await s.ev(`!document.querySelector('[data-material="${glassId}"][data-low]')`), `${tag} stock: no longer low`);
await s.click(`tr:has([data-material="${frameId}"]) [data-move-open]`);
await s.wait(`!!document.querySelector('[data-move-for="${frameId}"]')`);
await s.click('[data-move-kind="count"]');
await s.wait(`!!document.querySelector('[data-move-for="${frameId}"][data-move-form="count"]')`);
await s.fill(`[data-move-for="${frameId}"] [data-move-qty]`, "28");
await s.click("[data-move-save]");
// the reason field is required: the phone itself stops the save and points at it
check(await s.ev(`!!document.querySelector('[data-move-for="${frameId}"][data-move-form="count"] [data-move-reason]:invalid')`), `${tag} stock: a count needs its reason`);
await s.fill(`[data-move-for="${frameId}"] [data-move-reason]`, "Inventaire, 2 m abîmés");
await s.click("[data-move-save]");
check(await s.wait(`(document.querySelector('tr:has([data-material="${frameId}"]) [data-available]')?.innerText ?? '').includes('28 m')`, 10000), `${tag} stock: counted, 28 m`);
await s.go(`${base}/admin/stock/${glassId}`);
check(!(await s.ev("!!document.querySelector('[data-material-form]')")), `${tag} material: staff see no edit form`);
check(!(await s.ev("document.body.innerText.includes('180')")), `${tag} material: staff never see the cost price`);

// ---- a configurator quote, accepted: the order reserves its glass and frame
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Rachid Amrani ${run}`, phone: `+2126${tail}`, lang: "fr" } }))[0];
const design = { v: 1, query: "", spec: { shape: "rect", width: 100, height: 50, frame: "brass", glass: "clear", led: "none", antifog: false, mount: "wall", qty: 1 } };
const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Rectangle laiton", qty: 2, unit_c: 250000, design }] }));
const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
await s.go(`${base}/admin/quotes/${qn}`);
await s.click("[data-accept]");
await s.click("[data-accept-form] button.btn:not(.btn-quiet)");
check(await s.wait(`/^\\/admin\\/orders\\/C-\\d{4}-\\d{4}$/.test(location.pathname)`, 10000), `${tag} accept: the order opens`);
const number = await s.ev("location.pathname.split('/').pop()");
// the reservation runs right after the answer: reload until it shows
let reserved = false;
for (let i = 0; i < 10 && !reserved; i++) {
  await s.go(`${base}/admin/orders/${number}?tab=fabrication#materiaux`);
  reserved = await s.ev(`document.querySelectorAll('[data-reservation="reserved"]').length === 2`);
  if (!reserved) await new Promise((x) => setTimeout(x, 700));
}
check(reserved, `${tag} order: glass and frame reserved for the two mirrors`);
const mats = await text(s, "[data-materials-list]");
check(mats.includes(`Verre clair 4 mm ${run}`) && mats.includes(`Profilé laiton ${run}`), `${tag} order: the right glass and profile`);
check(!(await s.ev("!!document.querySelector('[data-margin]')")), `${tag} order: staff don't see cost or margin`);
await screen(s, "order materials", "[data-materials]");
// the mount and the box have no material yet: recalculating says so, and does not double
await s.click("[data-materials-recalc]");
check(await s.wait(`(document.querySelector('[data-materials] .alert')?.innerText ?? '').includes('pas encore dans le stock')`, 10000), `${tag} order: recalculating names what is missing`);
check(await s.wait(`document.querySelectorAll('[data-reservation="reserved"]').length === 2`, 5000), `${tag} order: recalculating replaces, never doubles`);
// the glass is now held
await s.go(`${base}/admin/stock/${glassId}`);
const held = await text(s, "[data-reserved]");
check(/^1,[01]\d? m²$/.test(held.trim()), `${tag} material: about 1,1 m² reserved for 2 × 1 m × 0,5 m (${held})`);
check((await text(s, "[data-held]")).includes(number), `${tag} material: the order holding it is listed`);
// CON-253: the page's one next step is a stock movement; on a phone it is in the one bar at the bottom
const moveButtons = "[...document.querySelectorAll('[data-move-open]')].filter((e) => e.checkVisibility())";
check((await s.ev(`${moveButtons}.length`)) === 1, `${tag} material: one "Mouvement" button`);
if (w < 768) check(await s.ev(`(() => { const bar = document.querySelector('[data-sticky-action]'), r = bar.getBoundingClientRect(); return bar.contains(${moveButtons}[0]) && r.left === 0 && Math.round(r.bottom) === innerHeight && !document.querySelector('[data-nav="bar"]').checkVisibility(); })()`), `${tag} material: one bar at the bottom, in place of the tab bar`);
await s.ev(`${moveButtons}[0].click()`);
check(await s.wait(`!!document.querySelector('[data-move-for="${glassId}"][data-move-form="receive"]')`, 4000), `${tag} material: it opens the movement form`);
await s.key("Escape");
await s.wait(`!document.querySelector('[data-move-for="${glassId}"]')`, 4000);

// by hand: screws for the order; then remove them
const screws = ok(await svc.from("materials").insert({ name: `Vis inox ${run}`, kind: "fixing", unit: "piece", on_hand: 200, cost_c: 50 }).select("id").single()).id;
await s.go(`${base}/admin/orders/${number}?tab=fabrication#materiaux`);
await s.click("[data-materials-add]");
await setValue(s, "[data-materials-pick]", screws);
await s.fill("[data-materials-qty]", "8");
await s.click("[data-materials-add-save]");
check(await s.wait(`(document.querySelector('[data-materials-list]')?.innerText ?? '').includes('Vis inox ${run}')`, 10000), `${tag} order: screws added by hand`);

// ---- the cut step: what was reserved leaves the shelf
const steps = ok(await staffDb.from("production_steps").select("id, step").eq("order_id", ok(await staffDb.from("orders").select("id").eq("number", number).single()).id).eq("step", "cut"));
// tick it as the workshop board does (the board itself is covered by production.mjs)
ok(await staffDb.rpc("tick_step", { p_step: steps[0].id, p_done: true }));
await s.go(`${base}/admin/orders/${number}?tab=fabrication#materiaux`);
const used = await s.ev(`document.querySelectorAll('[data-reservation="used"]').length`);
check(used === 3, `${tag} cut: glass, frame and the screws are used (${used})`);
await s.go(`${base}/admin/stock/${glassId}`);
check((await text(s, "[data-reserved]")).trim() === "0 m²", `${tag} cut: nothing held any more`);
check((await text(s, "[data-moves]")).includes(number), `${tag} cut: the move names the order`);

// ---- the manager: cost and margin
await m.go(`${base}/admin/orders/${number}?tab=fabrication#materiaux`);
// the materials card streams in after the page shell: wait for it before reading
await m.wait("/MAD$/.test(document.querySelector('[data-margin-value]')?.innerText.trim() ?? '')", 10000);
const cost = await text(m, "[data-cost]");
const margin = await text(m, "[data-margin-value]");
check(/MAD$/.test(cost.trim()) && /MAD$/.test(margin.trim()), `${tag} manager: cost ${cost.trim()} and margin ${margin.trim()} shown`);
await screen(m, "order as manager", "[data-materials]");

await m.close();
await s.close();
process.exit(done());

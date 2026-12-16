// Phase 6b: purchase orders, receiving, the count screen and the stock check on a quote.
// Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/purchases.mjs http://localhost:3141 390 844
// The manager orders what is low from its supplier (prefilled), fixes a typo, sends it;
// staff receive it in two parts and count the shelf from the phone, without ever seeing a
// price; a draft quote says whether the stock covers its mirrors, and the supplier delay.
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
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");

// this run's materials are the only active ones for the kinds a mirror matches on
ok(await svc.from("materials").update({ active: false }).eq("active", true).in("kind", ["glass", "led", "driver", "mount", "packaging"]));
const sup = ok(await svc.from("suppliers").insert({ name: `Miroiterie ${run}`, phone: "+212600000001", email: `achats-${run}@fournisseur.test`, lead_days: 9 }).select("id").single()).id;
const mat = async (p) => ok(await svc.from("materials").insert(p).select("id").single()).id;
const glass = await mat({ name: `Verre clair ${run}`, kind: "glass", variant: "clear", unit: "m2", on_hand: 1, min_qty: 5, cost_c: 18000, supplier_id: sup });
const led = await mat({ name: `Ruban LED ${run}`, kind: "led", unit: "m", on_hand: 0, min_qty: 10, cost_c: 4000, supplier_id: sup });
await mat({ name: `Fixation murale ${run}`, kind: "mount", variant: "wall", unit: "piece", on_hand: 50 });
await mat({ name: `Carton ${run}`, kind: "packaging", unit: "piece", on_hand: 50 });
await mat({ name: `Alimentation 24 V ${run}`, kind: "driver", unit: "piece", on_hand: 50 });

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button:not(.link-btn), ${scope} a.btn, ${scope} .chip, ${scope} input:not([type=hidden]), ${scope} select, ${scope} textarea`)})]
    .filter((e) => e.offsetParent).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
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
};
const onHand = async (id) => Number(ok(await svc.from("materials").select("on_hand").eq("id", id).single()).on_hand);

// ---- the manager: from the low glass to a prefilled purchase order
const m = await open(w, h);
await login(m, team.manager);
await m.go(`${base}/admin/stock`);
await screen(m, "stock list");
check(await m.ev(`!!document.querySelector('tr:has([data-material="${glass}"]) [data-order-low]')`), `${tag} stock: the low glass offers "Commander"`);
await m.click(`tr:has([data-material="${glass}"]) [data-order-low]`);
check(await m.wait("location.pathname === '/admin/stock/commandes/new'", 10000), `${tag} order low: the new purchase form opens`);
check(await m.wait("document.querySelectorAll('[data-purchase-line]').length === 2"), `${tag} new purchase: the glass and the LED (both low, same supplier) are prefilled`);
check(await m.ev(`document.querySelector('[data-purchase-supplier]').value === ${JSON.stringify(sup)}`), `${tag} new purchase: the supplier is chosen`);
const lineOf = async (id) => m.ev(`[...document.querySelectorAll('[data-purchase-line]')].findIndex((li) => li.querySelector('[data-line-material]').value === ${JSON.stringify(id)})`);
const gi = await lineOf(glass), li = await lineOf(led);
check(await m.ev(`document.querySelectorAll('[data-line-qty]')[${gi}].value === '9' && document.querySelectorAll('[data-line-cost]')[${gi}].value === '180'`), `${tag} new purchase: 9 m² of glass, back to twice the minimum, at its last price`);
check(await m.ev(`document.querySelectorAll('[data-line-qty]')[${li}].value === '20'`), `${tag} new purchase: 20 m of LED`);
await screen(m, "new purchase");
// a third line, then removed; a typo is named with its line
await m.click("[data-line-add]");
check(await m.wait("document.querySelectorAll('[data-purchase-line]').length === 3"), `${tag} new purchase: a line is added`);
await m.click('[data-purchase-line="2"] [data-line-drop]');
check(await m.wait("document.querySelectorAll('[data-purchase-line]').length === 2"), `${tag} new purchase: and removed`);
await m.fill(`[data-purchase-line="${gi}"] [data-line-qty]`, "abc");
await m.fill("[data-purchase-note]", "Livrer le matin.");
await m.click("[data-purchase-save]");
check(await m.wait(`(document.querySelector('[data-purchase-form] .alert')?.innerText ?? '').startsWith('Ligne ${gi + 1} :')`, 10000), `${tag} new purchase: the wrong quantity is named with its line`);
check(await m.ev(`document.querySelector('[data-purchase-note]').value === 'Livrer le matin.'`), `${tag} new purchase: what was typed stays after a refusal`);
await m.fill(`[data-purchase-line="${gi}"] [data-line-qty]`, "9,5");
await m.click("[data-purchase-save]");
check(await m.wait("/^\\/admin\\/stock\\/commandes\\/BC-\\d{4}-\\d{4,}$/.test(location.pathname)", 10000), `${tag} new purchase: its page opens`);
const number = await m.ev("location.pathname.split('/').pop()");
check((await m.ev("document.querySelector('[data-purchase-status]').dataset.purchaseStatus")) === "draft", `${tag} purchase: a draft`);
check(await m.ev("!!document.querySelector('[data-purchase-form]')"), `${tag} purchase: the draft can still be changed`);
await screen(m, "purchase draft");
// CON-254: one next step in the header, or in the one bar at the bottom of a phone
const nexts = (b) => b.ev(`[...document.querySelectorAll('[data-next]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.next).join()`);
const oneBar = (b) => b.ev(`(() => { const r = document.querySelector('[data-sticky-action]')?.getBoundingClientRect(); return !!r && r.left === 0 && Math.round(r.bottom) === innerHeight && !document.querySelector('[data-nav="bar"]').checkVisibility(); })()`);
check((await nexts(m)) === "send", `${tag} draft: the one next step is to send it`);
if (w < 768) check(await oneBar(m), `${tag} draft: one bar at the bottom, in place of the tab bar`);
const wa = await m.ev("document.querySelector('[data-send-whatsapp]')?.href ?? ''");
const waText = decodeURIComponent(wa.split("text=")[1] ?? "");
check(wa.startsWith("https://wa.me/212600000001") && waText.includes(`Verre clair ${run} : 9,5 m²`) && !waText.includes("MAD"), `${tag} send: WhatsApp to the supplier with quantities, no prices`);
check((await m.ev("document.querySelector('[data-send-mail]')?.href ?? ''")).startsWith(`mailto:achats-${run}@fournisseur.test`), `${tag} send: e-mail to the supplier`);
const pdf = await m.ev(`fetch(document.querySelector('[data-pdf-view]').href).then(async (r) => r.headers.get('content-type') + ' ' + (await r.arrayBuffer()).byteLength)`);
check(/^application\/pdf \d{4,}/.test(pdf), `${tag} send: the PDF opens (${pdf})`);
await m.click("[data-mark-sent]");
check(await m.wait("document.querySelector('[data-purchase-status]')?.dataset.purchaseStatus === 'sent'", 10000), `${tag} send: marked as sent`);
check(await m.ev("!document.querySelector('[data-purchase-form]')"), `${tag} sent: no longer editable`);
check((await text(m, "[data-po-total]")).includes("MAD"), `${tag} sent: the manager sees the total`);

// ---- staff: receive in two parts, never a price
const s = await open(w, h);
await login(s, team.staff);
await s.go(`${base}/admin/stock/commandes`);
check(await s.ev(`!!document.querySelector('[data-purchase="${number}"]')`), `${tag} staff: the order is in the list of what's coming`);
check(!(await s.ev("!!document.querySelector('[data-purchase-new]')")), `${tag} staff: can't write a purchase order`);
await screen(s, "purchase list");
await s.go(`${base}/admin/stock/commandes/${number}`);
check(!(await s.ev("document.querySelector('main, [role=main]').innerText.includes('MAD')")), `${tag} staff: no price on the purchase order`);
check(!(await s.ev("!!document.querySelector('[data-send-panel]')")), `${tag} staff: no send panel`);
await screen(s, "receive");
check((await nexts(s)) === "receive", `${tag} staff: the one next step is to receive`);
if (w < 768) check(await oneBar(s), `${tag} staff: one bar at the bottom, in place of the tab bar`);
const rl = async (id) => s.ev(`[...document.querySelectorAll('[data-receive-line]')].find((e) => e.innerText.includes(${JSON.stringify(id)}))?.dataset.receiveLine`);
const gl = await rl(`Verre clair ${run}`), ll = await rl(`Ruban LED ${run}`);
check(await s.ev(`document.querySelector('[data-receive-line="${gl}"] [data-receive-qty]').value === '9,5'`), `${tag} receive: prefilled with what is expected`);
await s.fill(`[data-receive-line="${gl}"] [data-receive-qty]`, "5");
await s.fill(`[data-receive-line="${ll}"] [data-receive-qty]`, "");
await s.click("[data-receive-save]");
check(await s.wait("document.querySelector('[data-purchase-status]')?.dataset.purchaseStatus === 'partial'", 10000), `${tag} receive: part of it, "Reçu en partie"`);
check((await text(s, ":is(main, [role=main]) .alert-ok")).includes("Le reste est attendu"), `${tag} receive: says the rest is expected`);
check(await onHand(glass) === 6, `${tag} receive: the glass on the shelf went from 1 to 6 m²`);
check(await s.wait(`document.querySelector('[data-receive-line="${gl}"] [data-receive-qty]')?.value === '4,5'`, 5000), `${tag} receive: the rest, 4,5 m², is still expected`);
await s.click("[data-receive-save]");
check(await s.wait("document.querySelector('[data-purchase-status]')?.dataset.purchaseStatus === 'received'", 10000), `${tag} receive: all of it, "Reçu"`);
check(await s.ev("!document.querySelector('[data-receive]')"), `${tag} receive: nothing left to receive`);
check((await nexts(s)) === "", `${tag} receive: and no next step`);
check(await onHand(glass) === 10.5 && await onHand(led) === 20, `${tag} receive: 10,5 m² of glass and 20 m of LED on the shelf`);
const staffPdf = await s.ev(`fetch('/admin/stock/commandes/${number}/pdf').then((r) => r.headers.get('content-type'))`);
check(staffPdf !== "application/pdf", `${tag} staff: the PDF with prices stays closed (${staffPdf})`);

// ---- staff: the count screen
await s.go(`${base}/admin/stock/inventaire`);
await screen(s, "count");
check(!(await s.ev(`document.querySelector('[data-count-row="${glass}"]').innerText.includes('10,5')`)), `${tag} count: the expected quantity is not shown before counting`);
await s.fill(`[data-count-row="${glass}"] [data-count-qty]`, "10");
await s.fill(`[data-count-row="${led}"] [data-count-qty]`, "20");
check(await s.ev("document.querySelector('[data-count-save]').innerText.includes('2 comptages')"), `${tag} count: the button says how many are typed`);
const hit = await s.ev(`(() => { const b = document.querySelector('[data-count-save]'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`);
check(hit, `${tag} count: the save button is not covered by the bottom bar`);
await s.click("[data-count-save]");
check(await s.wait(`(document.querySelector('[data-count-form] .alert')?.innerText ?? '').includes('1 écart')`, 10000), `${tag} count: one difference recorded (${await text(s, "[data-count-form] .alert")})`);
check(await onHand(glass) === 10, `${tag} count: the glass is now 10 m²`);
const mv = ok(await svc.from("stock_moves").select("qty, reason").eq("material_id", glass).eq("kind", "count").order("created_at", { ascending: false }).limit(1))[0];
check(Number(mv.qty) === -0.5 && mv.reason.startsWith("Inventaire du "), `${tag} count: -0,5 m² with "${mv.reason}"`);

// ---- a draft quote: does the stock cover it?
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Salma ${run}`, phone: `+2126${tail}`, lang: "fr" } }))[0];
const spec = (width, height) => ({ v: 1, query: "", spec: { shape: "rect", width, height, frame: "none", glass: "clear", led: "back", antifog: false, mount: "wall", qty: 1 } });
const small = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Petit miroir", qty: 1, unit_c: 90000, design: spec(60, 40) }] }));
await s.go(`${base}/admin/quotes/${small}`);
check(await s.wait("document.querySelector('[data-stock-check]')?.dataset.stockCheck === 'ok'", 5000), `${tag} quote: a small mirror, "Stock suffisant"`);
await screen(s, "quote stock check", "[data-stock-check]");
const big = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Grands miroirs", qty: 4, unit_c: 400000, design: spec(200, 150) }] }));
await s.go(`${base}/admin/quotes/${big}`);
check(await s.wait("document.querySelector('[data-stock-check]')?.dataset.stockCheck === 'short'", 5000), `${tag} quote: four big mirrors, glass short`);
const gaps = await text(s, "[data-stock-gaps]");
check(gaps.includes(`Verre clair ${run}`) && /manque/.test(gaps), `${tag} quote: names the glass and how much is missing (${gaps.replace(/\n/g, " ")})`);
check((await text(s, "[data-stock-lead]")).includes("9 jours"), `${tag} quote: the supplier's 9-day delay`);

// leave no active mount, box, LED or driver behind: other runs (stock.mjs) count what a mirror reserves
ok(await svc.from("materials").update({ active: false }).eq("active", true).like("name", `%${run}`));

await m.close();
await s.close();
process.exit(done());

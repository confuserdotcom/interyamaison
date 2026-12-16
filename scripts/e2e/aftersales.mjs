// Phase 12: after-sales and AI, with no AI key at all (the state of a fresh install). Local build, local database:
//   npm run db:seed-users && node scripts/e2e/aftersales.mjs http://localhost:3187 390 844
// A delivered order gets an after-sales case (photo, status, cost, resolution), the list and the
// home page follow; a request's "Proposer une réponse" gives the ready-written greeting; the
// manager edits and resets a prompt in Réglages › IA; the photo studio plans shots and offers
// the prompts to copy, since no image key is set.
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
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
const staffId = (await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password })).data.user.id;
const ok = ({ data, error }) => { if (error) throw error; return data; };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());

// ---- an order taken through to delivered, and one still in the workshop
async function order(name, deliver) {
  const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: `+2126${tail}`, lang: "fr" } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Arche laiton", qty: 1, unit_c: 240000 }] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
  const o = ok(await staff.from("orders").select("id").eq("number", on).single());
  if (deliver) {
    for (const s of ok(await staff.from("production_steps").select("id").eq("order_id", o.id))) ok(await staff.rpc("tick_step", { p_step: s.id, p_done: true }));
    const items = ok(await staff.from("order_items").select("id").eq("order_id", o.id).eq("kind", "item")).map((i) => i.id);
    const d = ok(await staff.rpc("save_delivery", { p_id: null, p_version: null, p_order: o.id, p: { mode: "van", planned_on: today, slot: "morning", driver_id: staffId, address: "Rue des Orangers", items } }));
    ok(await staff.rpc("delivery_step", { p_id: d, p_to: "delivered" }));
  }
  return { number: on, id: o.id, request: r.id };
}
const done1 = await order("Nadia Alaoui", true);
const notYet = await order("Karim Idrissi", false);

// the database refuses a case on an order not yet delivered, whatever the form says
const refused = await staff.from("aftersales_cases").insert({ order_id: notYet.id, kind: "glass", description: "test" });
check(refused.error?.message === "not_delivered", `${tag} db: no case before delivery (${refused.error?.message})`);
// and the number and the warranty cannot be chosen by hand
const forged = await staff.from("aftersales_cases").insert({ order_id: done1.id, kind: "glass", description: "test", warranty_until: "2099-01-01" });
check(!!forged.error, `${tag} db: the warranty end cannot be set from outside`);

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} .chip, ${scope} input:not([type=hidden]):not(.sr-only):not([hidden]), ${scope} select`)})]
    .filter((e) => e.offsetParent).map((e) => (e.type === "checkbox" || e.type === "radio") && e.closest("label") ? e.closest("label") : e).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const setValue = (b, sel, v) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);

// ---- staff: the delivered order shows its warranty and opens a case
const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')");

await b.go(`${base}/admin/orders/${notYet.number}?tab=documents`);
check(await b.ev(`!document.querySelector('[data-order-warranty]')`), `${tag} order in the workshop: no warranty date yet`);

await b.go(`${base}/admin/orders/${done1.number}?tab=documents`);
const until = await b.ev(`document.querySelector('[data-order-warranty]')?.dataset.orderWarranty`);
check(!!until && until > today, `${tag} delivered order: warranty runs until ${until}`);
check(await b.ev(`document.querySelector('[data-sav]')?.dataset.sav`) === "0", `${tag} delivered order: no case yet`);
await b.click("[data-case-new]");
check(await b.wait(`!!document.querySelector('[data-case-form]')`), `${tag} order: the case form opens`);
await screen(b, "case form", "[data-case-form]");
// empty description: the browser holds the form back, nothing is created
await b.click("[data-case-form] button.btn:not(.btn-quiet)");
check(await b.ev(`location.pathname`) === `/admin/orders/${done1.number}`, `${tag} order: an empty case is not sent`);
await setValue(b, '[data-case-form] select[name="kind"]', "led");
await b.fill('[data-case-form] textarea[name="description"]', "La bande LED du bas clignote depuis 3 jours.");
await b.click("[data-case-form] button.btn:not(.btn-quiet)");
check(await b.wait(`/^\\/admin\\/sav\\/S-\\d{4}-\\d{4,}$/.test(location.pathname)`, 10000), `${tag} order: "Ouvrir le dossier" lands on the case`);
const caseNo = await b.ev(`location.pathname.split('/').pop()`);
// the case page streams in after the URL changes (loading.tsx)
await b.wait("!!document.querySelector('[data-case-state]')", 10000);
check(await b.ev(`document.querySelector('[data-case-state]')?.dataset.caseState`) === "open", `${tag} case: open`);
check(await b.ev(`document.querySelector('[data-warranty]')?.dataset.warranty`) === "on", `${tag} case: under warranty`);
check(await b.ev(`document.querySelector('[data-warranty-until]')?.dataset.warrantyUntil`) === until, `${tag} case: same warranty end as the order`);
await screen(b, "case page");
// CON-252: one next step, a word to the client; on a phone it is the one bar at the bottom
const nexts = () => b.ev(`[...document.querySelectorAll('[data-next]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.next).join()`);
check((await nexts()) === "whatsapp", `${tag} case: the one next step is to write to the client`);
if (w < 768) check(await b.ev(`(() => { const r = document.querySelector('[data-sticky-action]').getBoundingClientRect(); return r.left === 0 && Math.round(r.bottom) === innerHeight && !document.querySelector('[data-nav="bar"]').checkVisibility(); })()`), `${tag} case: one bar at the bottom, in place of the tab bar`);

// ---- a photo of the damage, shrunk in the browser, sent to private storage
await b.ev(`(async () => {
  const c = document.createElement('canvas'); c.width = 2400; c.height = 1800;
  const g = c.getContext('2d'); g.fillStyle = '#8a7a5c'; g.fillRect(0, 0, 2400, 1800);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'led.jpg', { type: 'image/jpeg' }));
  const i = document.querySelector('[data-case-photo-input]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
check(await b.wait(`document.querySelector('[data-case-photos]')?.dataset.casePhotos === "1"`, 20000), `${tag} case: the photo is saved`);
check(await b.wait(`(() => { const i = document.querySelector('[data-case-photos] img'); return !!i && i.complete && i.naturalWidth > 0; })()`, 10000), `${tag} case: the photo shows`);

// ---- "réglé" without saying what was done: refused, with the reason
await b.click('[data-case-status-pick="resolved"]');
check(await b.ev(`document.querySelector('[data-case-resolution]').required`), `${tag} case: "Réglé" makes "Ce qui a été fait" required`);
await b.ev(`document.querySelector('[data-case-resolution]').required = false`);
await b.click("[data-case-save]");
check(await b.wait(`/Écrivez ce qui a été fait/.test(document.querySelector('[data-case-edit] .alert')?.textContent ?? '')`), `${tag} case: the server refuses too, with a reason`);

// ---- a nonsense cost is refused; then a real one, in progress
await b.click('[data-case-status-pick="in_progress"]');
await b.fill("[data-case-cost]", "trois cents");
await b.click("[data-case-save]");
check(await b.wait(`/montant valable/.test(document.querySelector('[data-case-edit] .alert')?.textContent ?? '')`), `${tag} case: "trois cents" is not a cost`);
await b.fill("[data-case-cost]", "350,50");
await b.click("[data-case-save]");
check(await b.wait(`document.querySelector('[data-case-state]')?.dataset.caseState === "in_progress"`, 10000), `${tag} case: in progress`);
const row = ok(await svc.from("aftersales_cases").select("cost_c, status, version").eq("number", caseNo).single());
check(row.cost_c === 35050 && row.status === "in_progress", `${tag} db: 350,50 MAD stored as 35050 (${row.cost_c})`);

// ---- the list and the home page see it as to treat
await b.go(`${base}/admin/sav`);
check(await b.ev(`document.querySelector('[data-case="${caseNo}"]')?.dataset.caseStatus`) === "in_progress", `${tag} SAV list: the case waits under "À traiter"`);
await screen(b, "SAV list");
await b.go(`${base}/admin`);
check(await b.ev(`!!document.querySelector('[data-sav-open] a[href="/admin/sav/${caseNo}"]')`), `${tag} home: the open case is listed`);

// ---- settled, with what was done
await b.go(`${base}/admin/sav/${caseNo}`);
await b.click('[data-case-status-pick="resolved"]');
await b.fill("[data-case-resolution]", "Bande LED changée sur place, sous garantie.");
await b.click("[data-case-save]");
check(await b.wait(`document.querySelector('[data-case-state]')?.dataset.caseState === "resolved"`, 10000), `${tag} case: resolved`);
const rs = ok(await svc.from("aftersales_cases").select("resolved_at").eq("number", caseNo).single());
check(!!rs.resolved_at, `${tag} db: resolved_at is stamped`);
check((await nexts()) === "", `${tag} case: settled, nothing is left to do (writing to the client moves to "…")`);
await b.go(`${base}/admin/sav?tab=resolved`);
check(await b.ev(`!!document.querySelector('[data-case="${caseNo}"]')`), `${tag} SAV list: the case moves to "Réglés"`);
await b.go(`${base}/admin/orders/${done1.number}?tab=documents`);
check(await b.ev(`document.querySelector('[data-sav]')?.dataset.sav`) === "1", `${tag} order: the case is listed on the order`);

// ---- a request: "Proposer une réponse" with no key gives the ready-written greeting
const reqNo = ok(await svc.from("requests").select("number").eq("id", done1.request).single()).number;
await b.go(`${base}/admin/requests/${reqNo}`);
const t0 = Date.now();
await b.click("[data-draft-ask]");
check(await b.wait(`(document.querySelector('[data-draft-text]')?.value ?? '').length > 20`, 10000), `${tag} draft: a text appears with no key`);
check(Date.now() - t0 < 5000, `${tag} draft: in under 5 s without AI (${Date.now() - t0} ms)`);
check(/Nadia/.test(await b.ev(`document.querySelector('[data-draft-text]').value`)), `${tag} draft: it greets the client by name`);
await b.fill("[data-draft-text]", "Bonjour Nadia, votre devis arrive demain.");
check(/demain/.test(decodeURIComponent(await b.ev(`document.querySelector('[data-draft-wa]')?.href ?? ''`))), `${tag} draft: the WhatsApp link carries the edited text`);
await screen(b, "draft", "[data-draft]");

// ---- the manager: Réglages › IA, edit a prompt, then put the original back
const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
await m.click("[data-verify]");
await m.wait("location.pathname === '/admin'");
await m.go(`${base}/admin/settings/ai`);
const aiText = await m.ev(`document.querySelector('[data-ai-text]')?.dataset.aiText`);
const aiImage = await m.ev(`document.querySelector('[data-ai-image]')?.dataset.aiImage`);
// with no key in the server's environment both are off; with keys, the page names the provider
const keyless = !process.env.E2E_AI_KEYS;
check(keyless ? aiText === "off" : aiText !== "off", `${tag} IA: text provider shown (${aiText})`);
check(keyless ? aiImage === "off" : aiImage !== "off", `${tag} IA: image provider shown (${aiImage})`);
await screen(m, "settings IA");
const pid = await m.ev(`document.querySelector('[data-prompt]')?.dataset.prompt`);
const sel = `[data-prompt="${pid}"]`;
check(await m.ev(`!document.querySelector('${sel} [data-prompt-reset]')`), `${tag} IA: the original text has no "reset"`);
await m.fill(`${sel} [data-prompt-body]`, "Toujours vouvoyer. Jamais de prix sans devis.");
await m.click(`${sel} [data-prompt-save]`);
check(await m.wait(`!!document.querySelector('${sel} [data-prompt-reset]')`, 10000), `${tag} IA: the edit is saved and marked as changed`);
const pr = ok(await svc.from("ai_prompts").select("body").eq("id", pid).single());
check(pr.body === "Toujours vouvoyer. Jamais de prix sans devis.", `${tag} db: the new prompt is stored`);
await m.go(`${base}/admin/settings/ai`);
check(await m.ev(`document.querySelector('${sel} [data-prompt-body]').value`) === "Toujours vouvoyer. Jamais de prix sans devis.", `${tag} IA: the edit survives a reload`);
await m.click(`${sel} [data-prompt-reset]`);
check(await m.wait(`!document.querySelector('${sel} [data-prompt-reset]')`, 10000), `${tag} IA: "reset" brings the original back`);
check(ok(await svc.from("ai_prompts").select("body").eq("id", pid).single()).body === "", `${tag} db: an empty row means the built-in default`);

// ---- the photo studio, no image key: a plan and prompts to copy
await m.go(`${base}/admin/produits/studio`);
await m.ev(`(async () => {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 2000;
  const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1600, 2000); g.fillStyle = '#b08d57'; g.fillRect(400, 300, 800, 1400);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'miroir.jpg', { type: 'image/jpeg' }));
  const i = document.querySelector('[data-studio-photo]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
check(await m.wait(`!document.querySelector('[data-studio-plan]').disabled`, 10000), `${tag} studio: the photo is taken`);
await m.click("[data-studio-plan]");
check(await m.wait(`document.querySelectorAll('[data-shot]').length >= 3`, 15000), `${tag} studio: at least 3 shots planned with no key`);
check(await m.ev(`!!document.querySelector('[data-studio-nokey]') && !document.querySelector('[data-studio-all]')`), `${tag} studio: says how to add an image key, no "Générer"`);
await screen(m, "studio");

b.close(); m.close();
process.exit(done() ? 1 : 0);

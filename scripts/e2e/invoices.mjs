// Phase 7: invoices. Billing settings, an invoice from the order page, its PDF, the credit note,
// the month's list and its exports. Local build, local database:
//   npm run db:seed-users && node scripts/e2e/invoices.mjs http://localhost:3187 390 844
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
await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// start with no legal mentions; put back whatever was there at the end
const KEEP = "legal_name, legal_form, address, ice, if_number, rc, patente, vat_bp, footer";
const before = ok(await svc.from("invoice_settings").select(KEEP).eq("id", 1).single());
ok(await svc.from("invoice_settings").update({ legal_name: null, address: null, ice: null, if_number: null, rc: null, patente: null }).eq("id", 1));

// ---- an order of 2 550 MAD, 1 275 MAD deposit received in cash
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: { source: "configurator", name: "Salma Facture", phone: `+2126${tail}`, lang: "fr" } }))[0];
const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
  { kind: "item", label: "Miroir arche sur mesure", detail: "Dimensions : 80 × 160 cm", qty: 1, unit_c: 240000 },
  { kind: "delivery", label: "Livraison Oujda", qty: 1, unit_c: 15000 },
] }));
const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
const sentV = ok(await staff.from("quotes").select("version").eq("id", q.id).single()).version;
const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: sentV }));
const order = ok(await staff.from("orders").select("id").eq("number", on).single());
ok(await staff.rpc("record_payment", { p_order: order.id, p_kind: "deposit", p_method: "cash", p_amount: 127500, p_on: new Date().toISOString().slice(0, 10), p_note: null }));

// the admin's page body is a div with role=main (the kit's AppShell), not a <main> tag.
// Touch targets: 44 px on phone, from 768 px up the kit's controls are 36 px (32 leaves room).
// The views kit's search field is a bare input inside its drawn box: the box is what is tapped.
const screen = async (b, name, scope = ":is(main, [role=main])") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} :is(button, a.btn, a[class*=min-h-11], input:not([type=hidden]), select)`)})]
    .filter((e) => e.offsetParent).map((e) => [e, e.type === "radio" ? e.closest("label") ?? e : e.type === "search" ? e.closest("[data-view-bar] .order-last") ?? e : e])
    .filter(([, t]) => t.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map(([e]) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is tall enough to tap (${small.join(", ")})`);
};
const fetchHead = (b, href) => b.ev(`fetch(${JSON.stringify(href)}).then(async (r) => { const buf = new Uint8Array(await r.arrayBuffer());
  return { status: r.status, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), head: new TextDecoder().decode(buf.slice(0, 5)), text: new TextDecoder().decode(buf.slice(0, 500000)) }; })`);

// ---- staff: no invoice until the manager fills the legal mentions
const s = await open(w, h);
await s.go(`${base}/admin/login`);
await s.fill('input[name="email"]', team.staff.email);
await s.fill('input[name="password"]', team.staff.password);
await s.click("[data-login]");
await s.wait("!location.pathname.startsWith('/admin/login')");
await s.go(`${base}/admin/orders/${on}?tab=documents`);
check(await s.wait("!!document.querySelector('[data-invoicing-off]')"), `${tag} staff: invoicing is off until the mentions are filled`);
check(!(await s.ev("!!document.querySelector('[data-invoicing-off] a')")), `${tag} staff: no link to a settings page they can't open`);
check(!(await s.ev("!!document.querySelector('[data-invoice-open]')")), `${tag} staff: no invoice button yet`);

// ---- the manager fills Réglages, Facturation, the way people type it
const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
await m.click("[data-verify]");
await m.wait("location.pathname === '/admin'");
await m.go(`${base}/admin/orders/${on}?tab=documents`);
check(await m.wait("!!document.querySelector('[data-invoicing-off] a[href=\"/admin/settings/billing\"]')"), `${tag} manager: a link leads to the billing settings`);
await m.go(`${base}/admin/settings/billing`);
check(await m.wait("!!document.querySelector('[data-missing]')"), `${tag} billing: what is missing is listed`);
await screen(m, "billing");
await m.fill('input[name="legal_name"]', "Interya   Maison SARL");
await m.fill('textarea[name="address"]', "12 Bd Mohammed V, Oujda");
await m.fill('input[name="ice"]', "12345");
await m.fill('input[name="if_number"]', "1234-5678");
await m.fill('input[name="rc"]', "4567 Oujda");
await m.fill('input[name="patente"]', "45.678.901");
await m.click("[data-save]");
check(await m.wait("document.body.innerText.includes(\"L'ICE compte 15 chiffres.\")"), `${tag} billing: a short ICE is refused, in words`);
check(await m.ev(`document.querySelector('input[name="legal_name"]').value`) === "Interya   Maison SARL", `${tag} billing: what was typed stays after a refusal`);
await m.fill('input[name="ice"]', "001 234 567 000 089");
await m.click("[data-save]");
check(await m.wait("!document.querySelector('[data-missing]') && document.body.innerText.includes('Enregistré.')"), `${tag} billing: saved, nothing missing`);
const saved = ok(await svc.from("invoice_settings").select("legal_name, ice, if_number, patente").eq("id", 1).single());
check(saved.ice === "001234567000089" && saved.if_number === "12345678" && saved.legal_name === "Interya Maison SARL", `${tag} billing: stored clean (${saved.ice}, ${saved.if_number})`);

// ---- the manager invoices the whole order
await m.go(`${base}/admin/orders/${on}?tab=documents`);
check(await m.wait("!!document.querySelector('[data-invoice-open]')"), `${tag} order: an invoice can be made`);
await m.click("[data-invoice-open]");
check(await m.wait("!!document.querySelector('[data-invoice-form]')"), `${tag} order: the invoice form opens`);
check(await m.ev(`document.querySelector('[data-invoice-form] input[name="name"]').value`) === "Salma Facture", `${tag} order: the client's name is filled in`);
check(await m.ev(`document.querySelectorAll('[data-invoice-form] input[name="payment"]').length`) === 2, `${tag} order: whole order or the received deposit`);
await screen(m, "invoice form", "[data-invoices]");
await m.fill('[data-invoice-form] input[name="ice"]', "42");
await m.click("[data-invoice-issue]");
check(await m.wait("document.querySelector('[data-invoice-form]')?.innerText.includes('15 chiffres')"), `${tag} order: a bad client ICE is refused`);
await m.fill('[data-invoice-form] textarea[name="address"]', "8 rue Ibn Sina, Oujda");
await m.fill('[data-invoice-form] input[name="ice"]', "");
await m.click("[data-invoice-issue]");
check(await m.wait("!!document.querySelector('[data-invoice^=\"F-\"]')", 15000), `${tag} order: the invoice is in the list`);
const fn = await m.ev("document.querySelector('[data-invoice^=\"F-\"]').dataset.invoice");
check(!(await m.ev("!!document.querySelector('[data-invoice-form]')")), `${tag} order: the form closes after issuing`);
check(!(await m.ev("!!document.querySelector('[data-invoice-open]')")), `${tag} order: no second invoice for an invoiced order`);
const inv = ok(await svc.from("invoices").select("ttc_c, paid_c, buyer").eq("number", fn).single());
check(Number(inv.ttc_c) === 255000 && Number(inv.paid_c) === 127500, `${tag} order: the invoice carries the total and what was paid (${inv.ttc_c}, ${inv.paid_c})`);
check(inv.buyer.address === "8 rue Ibn Sina, Oujda", `${tag} order: the typed address is on the invoice`);
const pdf = await fetchHead(m, `/admin/invoices/${fn}/pdf`);
check(pdf?.type === "application/pdf" && pdf.head === "%PDF-", `${tag} pdf: it is a PDF (${pdf?.type})`);
check(pdf?.disp?.includes(`${fn}.pdf`) && pdf.disp.startsWith("inline"), `${tag} pdf: named after the number, opens in the browser`);
const stored = ok(await svc.from("invoices").select("pdf_path").eq("number", fn).single()).pdf_path;
check(!!stored, `${tag} pdf: kept after the first read (${stored})`);
const again = await fetchHead(m, `/admin/invoices/${fn}/pdf?telecharger`);
check(again?.head === "%PDF-" && again.disp?.startsWith("attachment"), `${tag} pdf: the download saves the same file`);
const anon = await fetch(`${base}/admin/invoices/${fn}/pdf`, { redirect: "manual" });
check(anon.status >= 300 && anon.status < 400, `${tag} pdf: closed to visitors (${anon.status})`);
await m.go(`${base}/admin/orders/${on}?tab=historique`);
check(await m.wait(`document.body.innerText.includes('a émis la facture ${fn}')`), `${tag} order: the history shows the invoice`);
await m.tab("documents");
await screen(m, "order with invoice", "[data-invoices]");

// ---- staff sees it, cannot cancel it
await s.go(`${base}/admin/orders/${on}?tab=documents`);
check(await s.wait(`!!document.querySelector('[data-invoice="${fn}"]')`), `${tag} staff: sees the invoice`);
check(!(await s.ev("!!document.querySelector('[data-invoice-cancel]')")), `${tag} staff: no cancel`);

// ---- the manager cancels it with a credit note
await m.click(`[data-invoice="${fn}"] [data-invoice-cancel]`);
check(await m.wait("!!document.querySelector('[data-cancel-form]')"), `${tag} cancel: asks why`);
await m.fill('[data-cancel-form] input[name="reason"]', "Erreur d'adresse");
await m.click("[data-cancel-form] .btn-danger");
check(await m.wait("!!document.querySelector('[data-invoice^=\"AV-\"]')", 15000), `${tag} cancel: the credit note is in the list`);
const av = await m.ev("document.querySelector('[data-invoice^=\"AV-\"]').dataset.invoice");
check(await m.ev(`document.querySelector('[data-invoice="${fn}"]').innerText.includes('Annulée par ${av}')`), `${tag} cancel: the invoice stays, marked cancelled`);
check(await m.wait("!!document.querySelector('[data-invoice-open]')"), `${tag} cancel: a new invoice can be made`);
await m.tab("historique");
check(await m.wait(`document.body.innerText.includes("a annulé la facture ${fn} par l'avoir ${av}")`), `${tag} cancel: the history shows the credit note`);
const avPdf = await fetchHead(m, `/admin/invoices/${av}/pdf`);
check(avPdf?.head === "%PDF-", `${tag} cancel: the credit note has its PDF`);

// ---- the month's list and exports
const month = new Date().toISOString().slice(0, 7);
await m.go(`${base}/admin/invoices?q=${on}`);
check(await m.wait(`document.querySelector('[data-month]')?.dataset.month === '${month}'`), `${tag} list: opens on this month`);
check(await m.ev(`!!document.querySelector('[data-invoice-row="${fn}"]') && !!document.querySelector('[data-invoice-row="${av}"]')`), `${tag} list: the invoice and its credit note`);
check(await m.ev(`document.querySelector('[data-invoice-row="${fn}"]').closest('[data-view-section]').dataset.viewSection === "cancelled"`), `${tag} list: the invoice is under "Annulées"`);
check(await m.ev(`!!document.querySelector('nav a[href="/admin/invoices"][aria-current="page"]')`), `${tag} list: Factures is in the sales menu`);
await screen(m, "invoice list");
// the month's exports are the owner's and the accountant's (export); the manager sees no button and is refused
check(await m.ev("!document.querySelector('[data-export-zip], [data-export-csv]')"), `${tag} export: the manager sees no export button`);
check((await fetchHead(m, `/admin/invoices/export?mois=${month}`))?.type?.startsWith("text/csv") !== true, `${tag} export: the manager is refused the file`);
const o = await open(w, h);
await o.go(`${base}/admin/login`);
await o.fill('input[name="email"]', team.owner.email);
await o.fill('input[name="password"]', team.owner.password);
await o.click("[data-login]");
await o.wait("!location.pathname.startsWith('/admin/login')");
await o.fill('input[name="code"]', await freshCode(team.owner.totpSecret));
await o.click("[data-verify]");
await o.wait("location.pathname === '/admin'");
await o.go(`${base}/admin/invoices`);
check(await o.wait("!!document.querySelector('[data-export-zip]') && !!document.querySelector('[data-export-csv]')"), `${tag} export: the owner has both buttons`);
const csv = await fetchHead(o, `/admin/invoices/export?mois=${month}`);
check(csv?.type?.startsWith("text/csv") && csv.disp?.includes(`factures-${month}.csv`), `${tag} csv: a CSV file (${csv?.type})`);
check(csv?.text.includes(`${fn};Facture;`) && csv.text.includes(`${av};Avoir;`) && csv.text.includes("-2550,00"), `${tag} csv: both rows, the credit note negative`);
const z = await fetchHead(o, `/admin/invoices/export?mois=${month}&zip`);
check(z?.type === "application/zip" && z.head.startsWith("PK"), `${tag} zip: a ZIP file (${z?.type})`);
const bad = await fetchHead(o, "/admin/invoices/export?mois=2026-13");
o.close();
check(bad?.status === 400, `${tag} export: a bad month is refused (${bad?.status})`);
// an old link, from before the filters (CON-174)
await m.go(`${base}/admin/invoices?mois=2001-01`);
check(await m.wait("!!document.querySelector('[data-invoices-empty]')"), `${tag} list: an empty month says so`);

s.close(); m.close();
ok(await svc.from("invoice_settings").update(before).eq("id", 1));
process.exit(done() ? 1 : 0);

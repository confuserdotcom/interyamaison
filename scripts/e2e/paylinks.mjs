// Phase 3: the quote PDF and card payment links, against a local build with a
// local database and test CMI values (never real keys):
//   CMI_CLIENT_ID=600000001 CMI_STORE_KEY=e2e-store-key CMI_GATEWAY_URL=https://testpayment.cmi.co.ma/fim/est3Dgate \
//   NEXT_PUBLIC_SITE_URL=http://localhost:3141 npx next build && … npx next start -p 3141
//   npm run db:seed-users && CMI_STORE_KEY=e2e-store-key node scripts/e2e/paylinks.mjs http://localhost:3141 390 844
// CMI itself is never called: its signed callback is made here, the way CMI's server would.
import { supabaseStatus } from "../db/local-status.mjs";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const STORE_KEY = process.env.CMI_STORE_KEY ?? "e2e-store-key";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- an order of 2 550 MAD with a 1 275 MAD deposit, made through the same functions as the screens
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: { source: "configurator", name: "Nadia Carte", phone: `+2126${tail}`, lang: "fr" } }))[0];
const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
  { kind: "item", label: "Miroir arche sur mesure", detail: "Dimensions : 80 × 160 cm", qty: 1, unit_c: 240000 },
  { kind: "delivery", label: "Livraison Oujda", qty: 1, unit_c: 15000 },
] }));
const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
const sentV = ok(await staff.from("quotes").select("version").eq("id", q.id).single()).version;
const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: sentV }));

// the same signature as CMI's ("ver3"), written again here so the server's is checked against it
const sign = (f) => {
  const keys = Object.keys(f).filter((k) => !["hash", "encoding"].includes(k.toLowerCase())).sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }));
  const esc = (v) => String(v).trim().replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
  return createHash("sha512").update([...keys.map((k) => esc(f[k])), esc(STORE_KEY)].join("|"), "utf8").digest("base64");
};
const cmiCalls = (fields) => fetch(`${base}/api/cmi/callback`, { method: "POST", body: new URLSearchParams(fields) }).then((x) => x.text());

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} input:not([type=hidden]), ${scope} select`)})]
    .filter((e) => e.offsetParent).map((e) => [e, e.type === "radio" ? e.closest("label") ?? e : e])
    .filter(([, t]) => t.getBoundingClientRect().height < 44).map(([e]) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')");

// ---- the quote's PDF
await b.go(`${base}/admin/quotes/${qn}`);
check(await b.wait("!!document.querySelector('[data-pdf-view]')"), `${tag} quote: the PDF can be opened`);
const pdf = await b.ev(`fetch(document.querySelector('[data-pdf-view]').href).then(async (r) => ({ type: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), head: new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)) }))`);
check(pdf?.type === "application/pdf" && pdf.head === "%PDF-", `${tag} quote: the PDF is a PDF (${pdf?.type})`);
check(pdf?.disp?.includes(`Devis-${qn}.pdf`), `${tag} quote: the file is named after the quote`);
check(await b.ev(`document.querySelector('[data-pdf-save]').getAttribute('href').endsWith('?telecharger')`), `${tag} quote: a download link saves the file`);
const anonPdf = await fetch(`${base}/admin/quotes/${qn}/pdf`, { redirect: "manual" });
check(anonPdf.status >= 300 && anonPdf.status < 400, `${tag} quote: the PDF is closed to visitors (${anonPdf.status})`);

// ---- a card payment link for the deposit
await b.go(`${base}/admin/orders/${on}?tab=paiements`);
check(!(await b.ev("!!document.querySelector('[data-paylink-off]')")), `${tag} order: card payment is on`);
await b.click("[data-paylink]");
check(await b.ev(`document.querySelector('[data-paylink-form] input[name="amount"]').value`) === "1275", `${tag} order: the link starts with the deposit due`);
await screen(b, "link form");
await b.click("[data-paylink-form] button.btn:not(.btn-quiet)");
check(await b.wait("document.querySelector('[data-paylink-open]')?.dataset.paylinkOpen === '127500'", 10000), `${tag} order: the link is ready to send`);
const url = await b.ev(`document.querySelector('[data-paylink-url]').value`);
check(/\/payer\/[0-9a-f]{64}$/.test(url ?? ""), `${tag} order: the link carries a secret token (${url?.slice(0, 40)}…)`);
check(await b.ev(`decodeURIComponent(document.querySelector('[data-paylink-send]').href).includes(${JSON.stringify(url)})`), `${tag} order: the WhatsApp message carries the link`);
await screen(b, "open link");
// SHOTS=dir keeps screenshots to look at
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/order-link-${w}.png`, { full: true });
const token = url.split("/").pop();

// ---- the client's pay page
const p = await open(w, h);
await p.go(`${base}/payer/${token}`);
check(await p.ev(`document.querySelector('[data-pay-status]')?.dataset.payStatus`) === "open", `${tag} pay page: open`);
check(await p.ev(`document.querySelector('[data-pay-amount]')?.dataset.payAmount`) === "127500", `${tag} pay page: the amount is the link's`);
// the page holds no e-mail or phone: the signed CMI form that carries them is built when Pay is
// pressed (CON-229). The post to CMI is stopped in the page, so nothing leaves the machine.
const html = await (await fetch(`${base}/payer/${token}`)).text();
check(!html.includes(tail) && !(await p.ev("!!document.querySelector('[data-pay-form], input[name=tel], input[name=email]')")), `${tag} pay page: no phone, no e-mail, no CMI form before Pay`);
await p.ev(`HTMLFormElement.prototype.submit = function () { window.__cmi = { action: this.action, fields: Object.fromEntries(new FormData(this)) }; }; true`);
await p.click('[data-link-pay="idle"] button');
check(await p.wait("!!window.__cmi", 10000), `${tag} pay page: Pay builds the CMI form`);
const form = await p.ev("window.__cmi");
check(form?.action === "https://testpayment.cmi.co.ma/fim/est3Dgate", `${tag} pay page: the form goes to CMI's page`);
check(!!form?.fields.tel?.includes(tail), `${tag} pay page: the form CMI gets carries the client's phone`);
const { HASH, ...unsigned } = form?.fields ?? {};
check(!!HASH && HASH === sign(unsigned), `${tag} pay page: the form's signature is CMI's ver3 (${Object.keys(unsigned).join(",")})`);
check(form?.fields.amount === "1275.00" && form?.fields.currency === "504", `${tag} pay page: 1275.00 in dirhams`);
check(!(await p.ev(`[...document.scripts].some((s) => /insights|analytics/.test(s.src))`)), `${tag} pay page: no analytics carries the link away`);
const head = await fetch(`${base}/payer/${token}`);
check(head.headers.get("referrer-policy") === "no-referrer" && /noindex/.test(head.headers.get("x-robots-tag") ?? ""), `${tag} pay page: no referrer, not indexed`);
await screen(p, "pay page");
if (process.env.SHOTS) await p.shot(`${process.env.SHOTS}/pay-${w}.png`);
check(p.errors.length === 0, `${tag} pay page: no script errors (${p.errors.join(" | ")})`);

// ---- CMI calls back: a forged amount takes nothing; the signed payment is recorded once
const paid = { ...unsigned, ProcReturnCode: "00", Response: "Approved", TransId: `E2E${tail}`, AuthCode: "P00001" };
check(await cmiCalls({ ...paid, amount: "1.00", HASH }) === "FAILURE", `${tag} CMI: a changed amount breaks the signature`);
check(await cmiCalls({ ...paid, amount: "1.00", HASH: sign({ ...paid, amount: "1.00" }) }) === "FAILURE", `${tag} CMI: a signed amount that isn't the link's takes nothing`);
check(await cmiCalls({ ...paid, HASH: sign(paid) }) === "ACTION=POSTAUTH", `${tag} CMI: the payment is recorded and taken`);
check(await cmiCalls({ ...paid, HASH: sign(paid) }) === "ACTION=POSTAUTH", `${tag} CMI: a repeated call is answered the same`);
const declined = { ...unsigned, ProcReturnCode: "05", Response: "Declined", TransId: `E2X${tail}` };
check(await cmiCalls({ ...declined, HASH: sign(declined) }) === "APPROVED", `${tag} CMI: a declined card is acknowledged, nothing recorded`);
const pays = ok(await staff.from("payments").select("method, amount_c, external_id").eq("order_id", ok(await staff.from("orders").select("id").eq("number", on).single()).id));
check(pays.length === 1 && pays[0].method === "cmi" && pays[0].amount_c === 127500, `${tag} CMI: one payment of 1 275 MAD (${pays.length})`);

// ---- back from CMI: the client's browser lands on the page, which reads the database
const back = await fetch(`${base}/api/cmi/retour?t=${token}&r=ok`, { method: "POST", redirect: "manual" });
check(back.status === 303 && back.headers.get("location")?.endsWith(`/payer/${token}?retour=ok`), `${tag} return: back to the pay page (${back.status})`);
await p.go(`${base}/payer/${token}?retour=ok`);
check(await p.ev(`document.querySelector('[data-pay-status]')?.dataset.payStatus`) === "paid", `${tag} pay page: paid, and thanks`);
check(!(await p.ev("!!document.querySelector('[data-pay-form]')")), `${tag} pay page: no second payment on a paid link`);
p.close();

// ---- the order shows it; a new link for the balance can be cancelled
await b.go(`${base}/admin/orders/${on}?tab=paiements`);
check(await data(b, "[data-paid-amount]", "paidAmount") === "127500", `${tag} order: the card payment counts`);
check(await b.ev(`!!document.querySelector('[data-payment="deposit"]')?.textContent.includes('CMI')`), `${tag} order: listed as a card payment`);
await b.tab("historique");
check(await b.ev(`[...document.querySelectorAll('[data-event="payment"]')].some((e) => e.textContent.includes('carte'))`), `${tag} order: in the timeline`);
await b.tab("paiements");
check(!(await b.ev("!!document.querySelector('[data-paylink-open]')")), `${tag} order: the paid link is gone`);
await b.click("[data-paylink]");
check(await b.ev(`document.querySelector('[data-paylink-form] input[name="kind"]:checked')?.value`) === "balance", `${tag} order: then the balance`);
await b.click("[data-paylink-form] button.btn:not(.btn-quiet)");
check(await b.wait("document.querySelector('[data-paylink-open]')?.dataset.paylinkOpen === '127500'", 10000), `${tag} order: a balance link of 1 275 MAD`);
const token2 = (await b.ev(`document.querySelector('[data-paylink-url]').value`)).split("/").pop();
await b.click("[data-paylink-cancel]");
check(await b.wait("!document.querySelector('[data-paylink-open]')", 10000), `${tag} order: the link is cancelled`);
const v = ok(await svc.rpc("payment_link_view", { p_token: token2 }))[0];
check(v?.status === "cancelled", `${tag} order: the cancelled link no longer pays`);
check(b.errors.length === 0, `${tag} admin: no script errors (${b.errors.join(" | ")})`);
b.close();

async function data(br, sel, key) { return br.ev(`document.querySelector(${JSON.stringify(sel)})?.dataset[${JSON.stringify(key)}] ?? null`); }
process.exit(done() ? 1 : 0);

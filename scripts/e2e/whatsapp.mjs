// Phase 9c: WhatsApp at zero running cost, against a local build that talks to a stand-in Meta:
//   node scripts/e2e/whatsapp-fake.mjs 3197 &
//   WHATSAPP_TOKEN=wa_e2e WHATSAPP_PHONE_ID=123 WHATSAPP_APP_SECRET=e2e-app-secret-123456 WHATSAPP_VERIFY_TOKEN=e2e-verify \
//   WHATSAPP_API_URL=http://127.0.0.1:3197 (build and start)
//   node scripts/e2e/whatsapp.mjs http://localhost:3187 390 844 http://127.0.0.1:3197
// The client writes first (signed by Meta); the request's history shows it, the client gets one free
// confirmation with their link, Meta's retry changes nothing, a bad signature is refused; the team
// answers from the request page; an unknown number becomes a WhatsApp request with no link sent.
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", waUrl = "http://127.0.0.1:3197"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const SECRET = "e2e-app-secret-123456";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
ok(await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const digits = () => `2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const sent = async () => (await fetch(`${waUrl}/sent`)).json();
const until = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 250) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
ok(await svc.from("automations").update({ enabled: true }).eq("id", "auto_reply").select("id"));
ok(await svc.from("automations").update({ enabled: false }).eq("id", "wa_templates").select("id"));

/** what Meta posts for one text message */
const envelope = (from, text, id = `wamid.in-${Math.random().toString(36).slice(2)}`) => JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: {
  messaging_product: "whatsapp", metadata: { phone_number_id: "123" }, contacts: [{ wa_id: from, profile: { name: "Leila B." } }],
  messages: [{ id, from, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text } }],
} }] }] });
const post = (raw, sig = `sha256=${createHmac("sha256", SECRET).update(raw).digest("hex")}`) =>
  fetch(`${base}/api/whatsapp`, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sig }, body: raw });

// ---- a request from the site, with a quote sent (so it has a private link)
const from = digits();
const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: "Leila Bennani", phone: `+${from}`, lang: "fr", message: "Un miroir ovale" } }))[0];
const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir ovale 60", qty: 1, unit_c: 120000 }] }));
const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
ok(await svc.from("requests").update({ status: "new", first_reply_at: null }).eq("id", r.id).select("id"));

// ---- Meta checks the address
check((await fetch(`${base}/api/whatsapp?hub.mode=subscribe&hub.verify_token=e2e-verify&hub.challenge=42`).then((x) => x.text())) === "42", `${tag} webhook: Meta's check gets the challenge back`);
check((await fetch(`${base}/api/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1`)).status === 403, `${tag} webhook: a wrong verify token is refused`);

// ---- the client writes first
await fetch(`${waUrl}/sent`, { method: "DELETE" });
const raw = envelope(from, `Bonjour ! Ma demande ${r.number}`);
check((await post(raw, "sha256=00")).status === 401, `${tag} webhook: a bad signature is refused`);
check((await post(raw)).status === 200, `${tag} webhook: Meta's signed message is taken`);
const conf = await until(async () => (await sent()).find((m) => m.to === from));
check(!!conf && conf.type === "text" && /\/suivi\/[0-9a-f]{64}/.test(conf.text.body) && conf.text.body.includes("Bonjour Leila"), `${tag} webhook: one free confirmation with the private link`);
check((await post(raw)).status === 200, `${tag} webhook: Meta's retry is answered`);
await sleep(2500);
check((await sent()).filter((m) => m.to === from).length === 1, `${tag} webhook: the retry sends nothing again`);
const req = ok(await svc.from("requests").select("status, first_reply_at").eq("id", r.id).single());
check(req.status === "new" && req.first_reply_at === null, `${tag} webhook: the client writing does not count as the atelier's answer`);

// ---- the team answers from the request page, free
const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("location.pathname === '/admin'");
await b.go(`${base}/admin/requests/${r.number}`);
check(await b.ev(`[...document.querySelectorAll('[data-event="whatsapp_in"]')].some((li) => li.textContent.includes('Ma demande ${r.number}') && li.textContent.includes('Leila Bennani'))`), `${tag} request: the client's message is in the history, under their name`);
check(await b.ev(`[...document.querySelectorAll('[data-event="auto_reply"]')].some((li) => /WhatsApp automatique/.test(li.textContent) && li.textContent.includes('/suivi/'))`), `${tag} request: the automatic confirmation shows, with its text`);
check(await b.ev(`document.querySelector('[data-reply-state]')?.dataset.replyState === 'none'`), `${tag} request: still "sans réponse"`);
check(await b.ev(`/Gratuit encore 2[34] h/.test(document.querySelector('[data-wa-window]')?.textContent ?? '')`), `${tag} request: the reply box says how long it stays free`);
const reply = `Bonjour Leila, nous pouvons passer mardi pour les mesures ${Date.now() % 1000}.`;
await b.fill("[data-wa-reply-text]", reply);
await b.click("[data-wa-reply-send]");
check(await b.wait(`/Envoyé sur WhatsApp/.test(document.querySelector('[data-wa-reply]')?.textContent ?? '')`), `${tag} request: "Envoyé sur WhatsApp"`);
check((await sent()).some((m) => m.to === from && m.text?.body === reply), `${tag} request: the reply reached Meta, as free text`);
await b.go(`${base}/admin/requests/${r.number}`);
check(await b.ev(`[...document.querySelectorAll('[data-event="whatsapp"]')].some((li) => li.textContent.includes(${JSON.stringify(reply)}))`), `${tag} request: the reply is in the history`);
check(await b.ev(`document.querySelector('[data-reply-state]')?.dataset.replyState === 'done'`), `${tag} request: now answered`);
check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} request: no sideways scroll`);
const small = await b.ev(`[...document.querySelectorAll('[data-wa-reply] button, [data-wa-reply] textarea')].filter((e) => e.getBoundingClientRect().height < 44).length`);
check(small === 0, `${tag} request: the reply controls are 44px tall`);

// ---- an unknown number: a new WhatsApp request, and no link
const stranger = digits();
check((await post(envelope(stranger, `Bonjour, c'est pour ${r.number}`))).status === 200, `${tag} unknown: taken`);
const gen = await until(async () => (await sent()).find((m) => m.to === stranger));
check(!!gen && !/http/.test(gen.text.body), `${tag} unknown: a generic answer, never a link (even naming someone else's request)`);
const fresh = await until(async () => (await svc.from("requests").select("number, source, clients!inner(phone)").eq("clients.phone", `+${stranger}`)).data?.[0]);
check(fresh?.source === "whatsapp", `${tag} unknown: a new request with source WhatsApp`);
await b.go(`${base}/admin/requests`);
check(await b.ev(`document.body.textContent.includes(${JSON.stringify(fresh?.number ?? "-")})`), `${tag} unknown: it is in the requests list`);
b.close();

process.exit(done() ? 1 : 0);

// Phase 9a: automations. Against a local build started with a stand-in mail server:
//   node scripts/e2e/mail-fake.mjs 3198 &
//   RESEND_API_KEY=re_e2e EMAIL_FROM="Interya <atelier@example.com>" EMAIL_API_URL=http://localhost:3198 \
//   CRON_SECRET=<32 characters> (build and start)
//   CRON_SECRET=<same> node scripts/e2e/automations.mjs http://localhost:3187 390 844 http://localhost:3198
// The hourly call is refused without the secret; with it, an unanswered request and a quote with
// no answer go out once (a second call sends nothing). The manager sets the timing in Réglages,
// and a quote whose client has no e-mail waits on the home page for a WhatsApp follow-up.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900", mailUrl = "http://localhost:3198"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const secret = process.env.CRON_SECRET;
if (!secret) throw new Error("CRON_SECRET, as given to the build");
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
ok(await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const set = async (table, id, values) => ok(await svc.from(table).update(values).eq("id", id));
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const mails = async () => (await fetch(`${mailUrl}/mails`)).json();
const cron = (auth) => fetch(`${base}/api/cron`, { headers: auth ? { Authorization: auth } : {} });

// the defaults
for (const [id, wait] of Object.entries({ unanswered: 24, quote_followup: 3, late_orders: 8, balance_due: 3, weekly_summary: 8 }))
  ok(await svc.from("automations").update({ enabled: true, wait }).eq("id", id).select("id"));

// earlier runs' quotes leave the 30-day window, so the home card (oldest first, 8 shown) shows this run's
ok(await svc.from("quotes").update({ sent_at: daysAgo(40) }).eq("status", "sent").lt("sent_at", new Date().toISOString()).select("id"));

// ---- what is due: a request nobody answered for two days, a quote with no answer for four
const lost = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `Amal ${run}`, phone: phone(), lang: "fr", message: "Un miroir pour l'entrée" } }))[0];
await set("requests", lost.id, { created_at: daysAgo(2) });
async function quoted(name, email, lang = "fr") {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: phone(), lang, message: "Un devis", ...(email ? { email } : {}) } }))[0];
  const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir rond 70", qty: 1, unit_c: 300000 }] }));
  const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  await set("quotes", q.id, { sent_at: daysAgo(4) });
  return qn;
}
const mailQuote = await quoted(`Sara ${run}`, `sara.${run}@example.com`, "en");
const waQuote = await quoted(`Omar ${run}`, null);

// ---- the hourly call
check((await cron(null)).status === 401, `${tag} cron: refused without the secret`);
check((await cron(`Bearer ${secret}x`)).status === 401, `${tag} cron: refused with a wrong secret`);
await fetch(`${mailUrl}/mails`, { method: "DELETE" });
// two runs at once, as when the database and GitHub wake it together: one of them sends
const both = await Promise.all([cron(`Bearer ${secret}`), cron(`Bearer ${secret}`)]);
const reps = await Promise.all(both.map((r) => r.json()));
const rep = reps.find((r) => r.unanswered?.sent >= 1) ?? reps[0];
check(both.every((r) => r.status === 200) && rep.unanswered?.sent >= 1, `${tag} cron: runs and reports (${JSON.stringify(rep)})`);
const first = await mails();
check(first.filter((m) => m.text.includes(lost.number)).length === 1 && first.filter((m) => m.to[0] === `sara.${run}@example.com`).length === 1, `${tag} cron: two runs at once send each message once`);
const alert = first.find((m) => /sans réponse/.test(m.subject) && m.text.includes(lost.number));
check(!!alert && alert.to[0] === (ok(await svc.from("business_facts").select("email").single())).email, `${tag} cron: the atelier hears of the unanswered request`);
check(alert?.text.includes(`/admin/requests/${lost.number}`), `${tag} cron: the alert links to the request`);
const fu = first.find((m) => m.to[0] === `sara.${run}@example.com`);
check(!!fu && fu.subject === `Your quote ${mailQuote}` && /\/suivi\/[0-9a-f]{64}/.test(fu.text), `${tag} cron: the client gets a follow-up in English with their link`);
check(!first.some((m) => m.text.includes(waQuote)), `${tag} cron: no e-mail for the client without an address`);
const r2 = await (await cron(`Bearer ${secret}`)).json();
const again = (await mails()).filter((m) => m.text.includes(lost.number) || m.to[0] === `sara.${run}@example.com`);
check(again.length === 2, `${tag} cron: a second call sends nothing again (${JSON.stringify(r2)})`);
const req = ok(await svc.from("requests").select("id").eq("number", ok(await svc.from("quotes").select("requests(number)").eq("number", mailQuote).single()).requests.number).single());
const note = ok(await svc.from("request_events").select("kind, meta").eq("request_id", req.id).eq("kind", "email"));
check(note.some((e) => e.meta?.followup === mailQuote), `${tag} cron: the follow-up shows in the request's history`);

// ---- the manager
const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
await m.click("[data-verify]");
await m.wait("location.pathname === '/admin'");

// home: the quote with no e-mail waits for a WhatsApp follow-up
check(await m.ev(`!!document.querySelector('[data-follow-quote="${waQuote}"]')`), `${tag} home: the quote with no e-mail is in "Devis à relancer"`);
check(!(await m.ev(`!!document.querySelector('[data-follow-quote="${mailQuote}"]')`)), `${tag} home: the e-mailed one is not`);
check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} home: no sideways scroll`);

// Réglages, Automatisations
await m.go(`${base}/admin/settings`);
await m.click('a[href="/admin/settings/automations"]');
await m.wait("location.pathname === '/admin/settings/automations'");
check(await m.ev("document.querySelectorAll('[data-automation-row]').length === 13"), `${tag} settings: thirteen automations (client reminders included)`);
check(String(await m.ev(`document.querySelector('[data-automation-row="unanswered"] [data-last-sent]')?.textContent`)).startsWith("Dernier envoi"), `${tag} settings: when the alert last went out`);
check(await m.ev("document.querySelector('[data-last-run]')?.dataset.lastRun") === "ok", `${tag} settings: the last check is shown, and is recent`);
const row = '[data-automation="quote_followup"]';
// the number is shown whole beside its unit: "24" had no room left next to "heures" (CON-324)
const cut = await m.ev("[...document.querySelectorAll('[data-auto-wait]')].filter((e) => { const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(e).font; return e.clientWidth - 2 * parseFloat(getComputedStyle(e).paddingLeft) < c.measureText(e.value).width; }).map((e) => e.closest('[data-automation]').dataset.automation).join()");
check(cut === "", `${tag} settings: every waiting time is readable (${cut})`);
await m.fill(`${row} [data-auto-wait]`, "7", { clear: true });
await m.click(`${row} [data-auto-save]`);
await m.wait(`/Enregistré/.test(document.querySelector('${row}')?.textContent ?? '')`);
check((ok(await svc.from("automations").select("wait").eq("id", "quote_followup").single())).wait === 7, `${tag} settings: the follow-up now waits 7 days`);
// switched off: the next check sees nothing to follow up
await m.go(`${base}/admin/settings/automations`);
await m.click(`${row} [data-auto-enabled]`);
await m.click(`${row} [data-auto-save]`);
await m.wait(`/Enregistré/.test(document.querySelector('${row}')?.textContent ?? '')`);
check((ok(await svc.from("automations").select("enabled").eq("id", "quote_followup").single())).enabled === false, `${tag} settings: the follow-up is switched off`);
await m.go(`${base}/admin`);
check(!(await m.ev(`!!document.querySelector('[data-follow-quote="${waQuote}"]')`)), `${tag} home: switched off, no quote to follow up`);
await m.go(`${base}/admin/settings/automations`);
await m.click("[data-run-now]");
await m.wait("/Rien à envoyer|envoyé/.test(document.querySelector('[data-run-now]')?.closest('.stack-s')?.textContent ?? '')");
check(/Rien à envoyer|envoyé/.test(await m.ev("document.querySelector('[data-run-now]').closest('.stack-s').textContent")), `${tag} settings: "send now" answers`);
check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} settings: no sideways scroll`);
// each row reads top to bottom: title, text, timing; nothing sits on top of anything else
const clash = await m.ev(`[...document.querySelectorAll('[data-automation-row]')].flatMap((li)=>{
  const parts=[...li.children].map((e)=>e.getBoundingClientRect()).filter((r)=>r.height>0);
  return parts.slice(1).filter((r,i)=>r.top < parts[i].bottom - 1).map(()=>li.dataset.automationRow);
})`);
check(clash.length === 0, `${tag} settings: each row's title, text and form stack without overlap (${clash.join(", ")})`);
await m.close();

// staff can't open the settings
const s = await open(w, h);
await s.go(`${base}/admin/login`);
await s.fill('input[name="email"]', team.staff.email);
await s.fill('input[name="password"]', team.staff.password);
await s.click("[data-login]");
await s.wait("location.pathname === '/admin'");
await s.go(`${base}/admin/settings/automations`);
check(!(await s.ev("!!document.querySelector('[data-automation-row]')")), `${tag} staff: no automations page`);
await s.close();

for (const [id, wait] of Object.entries({ quote_followup: 3 }))
  ok(await svc.from("automations").update({ enabled: true, wait }).eq("id", id).select("id"));
process.exit(done());

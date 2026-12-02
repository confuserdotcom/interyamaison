// Client reminders (balance, delivery, visit). Against a local build started with a stand-in mail server:
//   node scripts/e2e/mail-fake.mjs 3198 &
//   RESEND_API_KEY=re_e2e EMAIL_FROM="Interya <atelier@example.com>" EMAIL_API_URL=http://localhost:3198 \
//   CRON_SECRET=<32 characters> (build and start)
//   CRON_SECRET=<same> node scripts/e2e/reminders.mjs http://localhost:3187 390 844 http://localhost:3198
// A client with an e-mail gets the balance reminder by e-mail from the hourly call; a client with only a
// phone waits on the home page, where WhatsApp opens with the text ready and "Envoyé" takes it off for good.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900", mailUrl = "http://localhost:3198"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const secret = process.env.CRON_SECRET;
if (!secret) throw new Error("CRON_SECRET, as given to the build");
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staffDb = createClient(st.API_URL, st.ANON_KEY, opts);
const ok = ({ data, error }) => { if (error) throw error; return data; };
ok(await staffDb.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const mails = async () => (await fetch(`${mailUrl}/mails`)).json();
const cron = () => fetch(`${base}/api/cron`, { headers: { Authorization: `Bearer ${secret}` } });

ok(await svc.from("automations").update({ enabled: true, wait: 3 }).eq("id", "balance_reminder").select("id"));
// earlier runs' balances leave the window, so the card shows this run's
const old = ok(await svc.from("deliveries").select("id").eq("status", "delivered").gt("delivered_at", daysAgo(30)));
if (old.length) ok(await svc.from("deliveries").update({ delivered_at: daysAgo(70), out_at: daysAgo(70) }).in("id", old.map((d) => d.id)).select("id"));

/** an accepted order, delivered four days ago, nothing paid */
async function delivered(name, email) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: phone(), lang: "fr", message: "Un miroir", ...(email ? { email } : {}) } }))[0];
  const qn = ok(await staffDb.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Miroir rond 70", qty: 1, unit_c: 300000 }] }));
  const q = ok(await staffDb.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staffDb.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staffDb.from("quotes").select("id, version").eq("id", q.id).single());
  const on = ok(await staffDb.rpc("accept_quote", { p_id: q2.id, p_version: q2.version }));
  const o = ok(await svc.from("orders").select("id, number").eq("number", on).single());
  ok(await svc.from("deliveries").insert({ order_id: o.id, mode: "van", status: "delivered", out_at: daysAgo(4), delivered_at: daysAgo(4) }).select("id"));
  ok(await svc.from("orders").update({ status: "delivered" }).eq("id", o.id).select("id"));
  return o;
}
const byMail = await delivered(`Leila ${run}`, `leila.${run}@example.com`);
const byHand = await delivered(`Hamid ${run}`, null);

// ---- the hourly call: the e-mail goes, the phone-only one stays
await fetch(`${mailUrl}/mails`, { method: "DELETE" });
const rep = await (await cron()).json();
check(rep.balance_reminder?.sent >= 1, `${tag} cron: the balance reminder runs (${JSON.stringify(rep.balance_reminder)})`);
const mail = (await mails()).find((m) => m.to[0] === `leila.${run}@example.com`);
check(mail?.subject === `Solde à régler : ${byMail.number}`, `${tag} cron: the client with an e-mail gets it`);
check(/\/suivi\/[0-9a-f]{64}/.test(mail?.text ?? "") && /3\s000\sMAD/.test(mail?.text ?? ""), `${tag} cron: with the amount and their page`);
// the atelier's own balance digest may list the order; no client reminder goes out for it
check(!(await mails()).some((m) => m.subject.startsWith("Solde à régler") && m.text.includes(byHand.number)), `${tag} cron: no e-mail for the phone-only client`);

// ---- the home page
const s = await open(w, h);
await s.go(`${base}/admin/login`);
await s.fill('input[name="email"]', team.staff.email);
await s.fill('input[name="password"]', team.staff.password);
await s.click("[data-login]");
await s.wait("location.pathname === '/admin'");
const row = `[data-reminder-subject="${byHand.id}:1"]`;
check(await s.ev(`!!document.querySelector('${row}')`), `${tag} home: the phone-only balance is in "Rappels à envoyer"`);
check(!(await s.ev(`!!document.querySelector('[data-reminder-subject="${byMail.id}:1"]')`)), `${tag} home: the e-mailed one is not`);
check(/Solde : C-\d{4}-\d{4}, reste 3\s000/.test(await s.ev(`document.querySelector('${row}').textContent`)), `${tag} home: says what and how much`);
const href = await s.ev(`document.querySelector('${row} [data-reminder-wa]').href`);
const text = decodeURIComponent(href.split("?text=")[1] ?? "");
check(href.startsWith("https://wa.me/2126"), `${tag} home: WhatsApp opens on the client's number`);
check(text.startsWith(`Bonjour Hamid, c'est l'atelier`) && text.includes(byHand.number) && /\/suivi\/[0-9a-f]{64}/.test(text), `${tag} home: the text is ready, with their page`);
check(await s.ev(`document.querySelector('${row} [data-reminder-wa]').target === '_blank'`), `${tag} home: WhatsApp opens beside the admin`);
check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} home: no sideways scroll`);
// nothing overflows the card on a phone
const spill = await s.ev(`(() => { const c = document.querySelector('[data-reminders-card]').getBoundingClientRect();
  return [...document.querySelectorAll('[data-reminders-card] li *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > c.right + 1 || r.left < c.left - 1); }).length; })()`);
check(spill === 0, `${tag} home: the card's rows stay inside it`);
await s.click(`${row} button[type="submit"]`);
await s.wait(`!document.querySelector('${row}')`);
check(!(await s.ev(`!!document.querySelector('${row}')`)), `${tag} home: "Envoyé" takes it off`);
const sent = ok(await svc.from("automation_sends").select("ok, detail").eq("key", "balance_reminder").eq("subject", `${byHand.id}:1`).single());
check(sent.ok === true && sent.detail?.by_hand === true, `${tag} home: kept as sent by hand`);
await s.go(`${base}/admin`);
check(!(await s.ev(`!!document.querySelector('${row}')`)), `${tag} home: still gone after a reload`);
await s.close();

process.exit(done());

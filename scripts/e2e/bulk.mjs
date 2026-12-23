// CON-92: ticking several rows and acting on them. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/bulk.mjs http://localhost:3192 1440 900
// Clients: tick by click, Shift+click a range, x on the focused row, Escape lets go; Exporter CSV
// writes the ticked clients only; Relancer lists WhatsApp drafts and sends nothing. A filter that
// hides a ticked row drops it. Production: tick two cards, "Étape suivante" asks first, then both
// move one column; a card someone else moved meanwhile is refused, not overwritten.
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- three clients sharing a word only this run uses, so a search shows exactly them
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
// letters only: the search also reads digits as a phone number, and the phones carry `run`
const letters = (n) => [...n].map((d) => "abcdefghij"[Number(d)]).join("");
const word = `Lot${letters(run)}`;
const names = [`Amal ${word}`, `Badr ${word}`, `Chaima ${word}`];
const phoneOf = (i) => `+2126${run}${i}${i}`;
for (const [i, name] of names.entries())
  ok(await svc.rpc("submit_request", { p: { source: "contact", name, phone: phoneOf(i), lang: "fr", message: "Bonjour, un miroir pour l'entrée." } }));

// ---- two accepted orders at the top of "À lancer"
const spec = { room: "bathroom", wall: "cream", shape: "arch", custom: null, width: 60, height: 120, frame: "oak", thickness: "regular",
  glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 110, qty: 1, ww: 300, wh: 260 };
async function order(name, i) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "configurator", name, phone: `+2127${run}${i}${i}`, lang: "fr", design: { v: 1, query: "s=arch", spec } } }))[0];
  const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
    { kind: "item", label: "Arche", detail: "60 × 120 cm", qty: 1, unit_c: 100000, design: { v: 1, query: "s=arch", spec } },
  ] }));
  const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
  ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
  ok(await svc.from("orders").update({ due_on: "2000-01-01" }).eq("number", on));
  return on;
}
// their own word, so the clients search above still finds three
const orders = [await order(`Driss Atelier${letters(run)}`, 1), await order(`Fadwa Atelier${letters(run)}`, 2), await order(`Ghita Atelier${letters(run)}`, 3)];
const statusOf = async (n) => ok(await svc.from("orders").select("status").eq("number", n).single()).status;

const box = (i) => `[data-view-row]:nth-child(${i + 1}) input[data-select-box]`;
const count = () => sleep(150).then(() => s.ev("document.querySelector('[data-selection-count]')?.textContent ?? ''"));
const roomy = async (where) => {
  check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  if (!phone) return;
  const small = await s.ev(`[...document.querySelectorAll('[data-selection-bar] button, [data-select-box]')].filter((e) => e.offsetParent)
    .map((e) => e.closest('label') ?? e).filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
};

const s = await open(w, h);
await loginAs(s, base, team.staff);

// ---- Clients, as a list
await s.go(`${base}/admin/clients?q=${word}&sort=name`);
check(await s.wait("document.querySelectorAll('[data-view-row]').length === 3"), `${tag} clients: the three test clients are listed`);
check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} clients: no bar while nothing is ticked`);
check(await s.ev(`document.querySelector('${box(0)}').getAttribute('aria-label')`) === `Sélectionner ${names[0]}`, `${tag} clients: each box is named after its client`);
await s.click(box(0));
check((await count()) === "1 sélectionné", `${tag} clients: a click ticks one row (${await count()})`);
// Shift+click: the range from the first row to the third
await s.ev(`document.querySelector('${box(2)}').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }))`);
check((await count()) === "3 sélectionnés", `${tag} clients: Shift+click ticks the range (${await count()})`);
check(await s.ev("document.querySelector('thead input[data-select-box]').checked"), `${tag} clients: the header box shows all ticked`);
await roomy("list, ticked");
if (shots) await s.shot(`${shots}/bulk-clients-${w}.png`);

// Exporter CSV: capture the file the page would save
await s.ev(`(() => { const make = URL.createObjectURL; URL.createObjectURL = (b) => { b.arrayBuffer().then((a) => (window.__csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(a))); return make(b); }; HTMLAnchorElement.prototype.click = function () { window.__file = this.download; }; })()`);
await s.click("[data-bulk-csv]");
await s.wait("!!window.__csv", 3000);
const csv = await s.ev("window.__csv ?? ''");
const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
check(csv.startsWith("﻿") && lines[0].startsWith("Nom;Téléphone;E-mail"), `${tag} csv: a BOM and French headers with semicolons`);
check(lines.length === 4 && names.every((n) => lines.some((l) => l.startsWith(n + ";"))), `${tag} csv: one line per ticked client (${lines.length - 1})`);
check(/^clients-\d{4}-\d{2}-\d{2}\.csv$/.test(await s.ev("window.__file ?? ''")), `${tag} csv: named clients-<date>.csv`);

// Relancer: drafts only
await s.click("[data-bulk-nudge]");
check(await s.wait("document.querySelectorAll('[data-nudge-link]').length === 3", 4000), `${tag} nudge: one WhatsApp draft per client`);
const link = await s.ev("document.querySelector('[data-nudge-link]').href");
check(link.startsWith("https://wa.me/2126") && link.includes("text=Bonjour"), `${tag} nudge: a wa.me link with the message ready`);
check(await s.ev("[...document.querySelectorAll('[data-nudge-link]')].every((a) => a.target === '_blank' && a.rel.includes('noopener'))"), `${tag} nudge: links open apart, nothing is sent from here`);
if (shots) await s.shot(`${shots}/bulk-nudge-${w}.png`);
await s.key("Escape");
await sleep(400);
check((await count()) === "3 sélectionnés", `${tag} nudge: closing the sheet keeps the selection`);

// Escape lets go; then the keyboard path: j to the first row, x ticks it, Shift+x ranges
await s.key("Escape");
check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} keys: Escape lets go of every row`);
await s.ev("document.activeElement?.blur()");
await s.key("j");
await s.key("x");
check((await count()) === "1 sélectionné", `${tag} keys: x ticks the focused row`);
await s.key("j");
await s.key("j");
await s.key("x", { shift: true });
check((await count()) === "3 sélectionnés", `${tag} keys: Shift+x ticks the range`);

// a search that hides a ticked row drops it from the selection
await s.go(`${base}/admin/clients?q=${encodeURIComponent(names[1])}`);
check(await s.wait("document.querySelectorAll('[data-view-row]').length === 1"), `${tag} filter: one client left`);
check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} filter: a new page starts with nothing ticked`);

// ---- Clients, as cards
await s.go(`${base}/admin/clients?q=${word}&sort=name&view=cards`);
check(await s.wait("document.querySelectorAll('[data-view-card]').length === 3"), `${tag} cards: three cards`);
await s.click("[data-view-cards] li:nth-child(2) input[data-select-box]");
check((await count()) === "1 sélectionné", `${tag} cards: a card's box ticks it, without opening the client`);
check((await s.url()).startsWith("/admin/clients?"), `${tag} cards: still on the list`);
check(await s.ev("[...document.querySelectorAll('[data-view-cards] input[data-select-box]')].every((e) => getComputedStyle(e.closest('span')).opacity === '1')"), `${tag} cards: once one is ticked, every box shows`);
await roomy("cards, ticked");
if (shots) await s.shot(`${shots}/bulk-cards-${w}.png`);
await s.key("Escape");

// ---- Production: tick two cards, move them on
await s.go(`${base}/admin/production?q=Atelier${letters(run)}`);
const card = (n) => `[data-view-section="confirmed"] tr:has([data-card="${n}"])`;
check(await s.wait(`!!document.querySelector('${card(orders[2])} input[data-select-box]')`), `${tag} board: cards in "À lancer" carry a box`);
await s.go(`${base}/admin/production?f=stage:ready`);
check(await s.ev("!!document.querySelector('[data-board]') && !document.querySelector('tr[data-view-row] input[data-select-box]')"), `${tag} board: "Prêtes" has no next step, so no box`);
await s.go(`${base}/admin/production?q=Atelier${letters(run)}`);
await s.click(`${card(orders[0])} input[data-select-box]`);
await s.click(`${card(orders[1])} input[data-select-box]`);
check((await count()) === "2 sélectionnés", `${tag} board: two cards ticked`);
await roomy("board, ticked");
if (shots) await s.shot(`${shots}/bulk-board-${w}.png`);
// someone else moves the second card first
ok(await svc.from("orders").update({ status: "on_hold" }).eq("number", orders[1]));
await s.click("[data-bulk-next]");
check(await s.wait("!!document.querySelector('[role=alertdialog]')", 3000), `${tag} board: moving several asks first`);
check(await s.ev("document.querySelector('[role=alertdialog]').textContent.includes('e-mail')"), `${tag} board: the question says whether the clients are told`);
if (shots) await s.shot(`${shots}/bulk-confirm-${w}.png`);
await s.click("[data-agent-confirm]");
check(await s.wait(`!document.querySelector('${card(orders[0])}')`, 8000), `${tag} board: the first card left "À lancer"`);
check((await statusOf(orders[0])) === "in_production", `${tag} board: the first order is in production`);
check((await statusOf(orders[1])) === "on_hold", `${tag} board: the card someone else moved kept their choice`);
check(await s.wait("[...document.querySelectorAll('[data-sonner-toast], [role=status], li[role=status]')].some((e) => /refusée/.test(e.textContent))", 4000), `${tag} board: the toast says one was refused`);
check(!(await s.ev("[...document.querySelectorAll('[data-sonner-toast], [role=status]')].some((e) => /Annuler/.test(e.textContent))")), `${tag} board: no Annuler, the e-mails are gone`);
check(!(await s.ev("!!document.querySelector('[data-selection-bar]')")), `${tag} board: the selection empties after the move`);

// one card: no question
await s.click(`${card(orders[2])} input[data-select-box]`);
check(await s.ev("(() => { const b = document.querySelector('[data-bulk-next]'); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()"), `${tag} board: the last toast does not cover the button`);
await s.click("[data-bulk-next]");
await sleep(300);
check(!(await s.ev("!!document.querySelector('[role=alertdialog]')")), `${tag} board: one card moves without a question`);
check(await s.wait(`!document.querySelector('${card(orders[2])}')`, 15000), `${tag} board: and leaves "À lancer"`);
check((await statusOf(orders[2])) === "in_production", `${tag} board: and is in production`);

s.close();
process.exit(done());

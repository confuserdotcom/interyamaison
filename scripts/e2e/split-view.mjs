// The split view (CON-185, spec D5 and D9): triage on the Boîte and Commandes with the keyboard, the record beside
// the list from 1280 px, the full page below. Needs the local database and a build:
//   npm run db:seed-users && node scripts/e2e/split-view.mjs http://localhost:3112 1440 900
//   … 390 844 checks that a phone gets the full page
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";
import { pickStep } from "./record.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), wide = w >= 1280;
const tag = `${w}px`;
const { check, done } = checker();
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const env = await supabaseStatus();
const svc = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// three requests of our own, found by a word nobody else uses
const run = `Triage${Date.now() % 1e7}`;
for (const n of [1, 2, 3]) {
  ok(await svc.rpc("submit_request", { p: { source: "contact", name: `${run} ${"ABC"[n - 1]}`, phone: `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, message: `Bonjour ${n}`, lang: "fr" } }));
}

const b = await open(w, h);
await loginAs(b, base, team.manager);
const list = `${base}/admin/requests?q=${run}`;
await b.go(list);
check(await b.wait(`document.querySelectorAll('[data-request]').length === 3`), `${tag} list: the three requests are there`);
const order = await b.ev(`[...document.querySelectorAll('[data-request]')].map((e) => e.dataset.request)`);
const fiche = () => b.ev(`new URLSearchParams(location.search).get('fiche')`);
const shows = (n) => b.wait(`new URLSearchParams(location.search).get('fiche') === ${JSON.stringify(n)} && document.querySelector('[data-split-pane] [data-request-page]') && document.querySelector('[data-split-list] a[aria-current="true"]')?.getAttribute('href')?.endsWith(${JSON.stringify(n)}) && !document.querySelector('[data-split-loading]')`, 10000);

if (!wide) {
  await b.click(`[data-request="${order[0]}"]`);
  check(await b.wait(`location.pathname === '/admin/requests/${order[0]}'`, 10000), `${tag}: a row opens its own page`);
  await b.go(`${base}/admin/requests?fiche=${order[1]}`);
  check(await b.wait(`location.pathname === '/admin/requests/${order[1]}'`, 10000), `${tag}: a split link opens the record's page`);
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag}: no sideways scroll`);
} else {
  // ---- the mouse
  await b.click(`[data-request="${order[0]}"]`);
  check(await shows(order[0]), `${tag} click: the record opens beside the list`);
  check((await b.ev("location.pathname")) === "/admin/requests" && (await b.ev("new URLSearchParams(location.search).get('q')")) === run, `${tag} click: the list and its search stay`);
  check(await b.wait(`document.activeElement === document.querySelector('[data-split-pane] [data-record-title]')`, 4000), `${tag} click: the focus goes to the record's name`);
  const box = await b.ev(`(() => { const l = document.querySelector('[data-split-list]').getBoundingClientRect(), p = document.querySelector('[data-split-pane]').getBoundingClientRect(); return { beside: p.left >= l.right, list: Math.round(l.width), wide: document.documentElement.scrollWidth > innerWidth }; })()`);
  check(box.beside && box.list >= 400 && box.list <= 440 && !box.wide, `${tag}: list and record side by side, the list about 420 px (${box.list})`);
  check(await b.ev(`document.querySelector('[data-split-list]').getAttribute('aria-label') === 'Liste' && document.querySelector('[data-split-pane]').getAttribute('aria-label') === 'Fiche' && document.querySelectorAll('h1').length === 1`), `${tag}: two named regions, one main heading`);

  // ---- the keyboard
  await b.key("j");
  check(await shows(order[1]), `${tag} j: the next record, from the one that is open`);
  await b.key("j");
  check(await shows(order[2]), `${tag} j: and the next`);
  await b.key("k");
  check(await shows(order[1]), `${tag} k: back up`);
  await b.ev("location.reload()"); await sleep(1500);
  check(await shows(order[1]), `${tag} reload: the same record is open`);
  await b.key("Escape");
  check(await b.wait(`!document.querySelector('[data-split-pane]') && document.activeElement?.getAttribute('href')?.endsWith('${order[1]}')`, 6000) && (await fiche()) === null, `${tag} Escape: the pane closes, its row has the focus`);
  await b.key("Enter");
  check(await b.wait(`location.pathname === '/admin/requests/${order[1]}'`, 10000), `${tag} Enter: the record's own page`);

  // ---- answering brings the next one
  await b.go(`${list}&fiche=${order[0]}`);
  await shows(order[0]);
  await b.ev(`(() => { const a = document.querySelector('[data-split-pane] [data-reply="whatsapp"]'); a.removeAttribute('target'); a.href = '#'; })()`);
  await b.click('[data-split-pane] [data-reply="whatsapp"]');
  check(await shows(order[1]), `${tag} answer: the next request opens by itself`);
  check(await b.wait(`(document.querySelector('.adm-toasts')?.innerText ?? '').includes('Réponse notée')`, 4000), `${tag} answer: a toast says what was done`);
  const ev = ok(await svc.from("requests").select("status").eq("number", order[0]).single());
  check(ev.status === "waiting", `${tag} answer: it is noted on the right request`);

  await b.go(`${base}/admin/requests?fiche=D-2020-9999`);
  check(await b.wait(`!!document.querySelector('[data-split-missing]') && !!document.querySelector('[data-inbox]')`, 8000), `${tag}: a record that is gone says so, the list stays`);

  // ---- an order: its tabs keep the list, its step moves from the pane
  const o = ok(await svc.from("orders").select("number").eq("status", "confirmed").not("client_id", "is", null).order("created_at", { ascending: false }).limit(1).single()).number;
  await b.go(`${base}/admin/orders?q=${o}&fiche=${o}`);
  check(await b.wait(`!!document.querySelector('[data-split-pane] [data-order-page]')`, 10000), `${tag} orders: the order opens beside the list`);
  const last = ok(await svc.from("orders").select("number").not("status", "in", "(cancelled,done)").order("created_at", { ascending: true }).limit(1).single()).number;
  await b.go(`${base}/admin/orders?fiche=${last}`);
  await b.wait(`!!document.querySelector('[data-split-pane] [data-order-page]')`, 10000);
  check(await b.wait(`(() => { const r = document.querySelector('[data-split-list] a[aria-current="true"]'); if (!r) return document.querySelectorAll('[data-view-more]').length > 0; const y = r.getBoundingClientRect(); return y.top >= 0 && y.bottom <= innerHeight; })()`, 4000), `${tag} orders: a link to an old order shows its row in the list`);
  await b.go(`${base}/admin/orders?q=${o}&fiche=${o}`);
  await b.wait(`!!document.querySelector('[data-split-pane] [data-order-tabs]')`, 10000);
  await b.ev(`[...document.querySelectorAll('[data-split-pane] [data-order-tabs] a')].find((a) => a.textContent.includes('Livraison')).click()`);
  check(await b.wait(`!!document.querySelector('[data-split-pane] [data-tab-panel="livraison"]') && location.pathname === '/admin/orders' && new URLSearchParams(location.search).get('q') === '${o}'`, 10000), `${tag} orders: a tab changes inside the pane, the list stays`);
  check(await pickStep(b, "En attente"), `${tag} orders: the step asks from the pane too`);
  await b.key("Escape");
  await sleep(400);
  check((await fiche()) === o, `${tag} orders: Escape answers the question first, the pane stays open`);
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
process.exit(done() ? 1 : 0);

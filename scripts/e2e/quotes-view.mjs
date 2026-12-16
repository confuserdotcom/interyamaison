// CON-174: the Quotes list as a view. Sections by state with their count and total, filters, sort,
// no group kept on reload, a client's own quotes from their heading, and old links (?tab=) that
// still open the same list. Against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/quotes-view.mjs http://localhost:3112 1440 900 fr
//   (then 390 844 en). SHOTS=/some/dir keeps screenshots. Nothing goes to the clients.
import { supabaseStatus } from "../db/local-status.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900", LANG = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768, en = LANG === "en";
const tag = `${w}px ${LANG}`;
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

// ---- one quote or more in each state, for clients sharing a word only this run uses
const run = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
const word = `Dv${[...run].map((d) => "abcdefghij"[Number(d)]).join("")}`;
const read = async (n) => ok(await staff.from("quotes").select("id, version").eq("number", n).single());
async function draft(name, i, unit_c) {
  const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: `${name} ${word}`, phone: `+2127${run}${String(i).padStart(2, "0")}`, lang: "fr" } }))[0];
  return ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [{ kind: "item", label: "Arche", qty: 1, unit_c }] }));
}
const send = async (n) => { const q = await read(n); ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" })); return n; };
const nadia = await draft("Nadia", 1, 500000);
const small = await draft("Sami", 2, 50000);
const karim = await send(await draft("Karim", 3, 200000));
ok(await svc.from("quotes").update({ valid_until: "2026-01-31" }).eq("number", karim));
const lina = await send(await draft("Lina", 4, 300000));
{ const q = await read(lina); ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q.version })); }
const omar = await send(await draft("Omar", 5, 400000));
ok(await staff.rpc("decline_quote", { p_id: (await read(omar)).id, p_reason: "e2e" }));
// Hiba's first quote is replaced by its second version
const old = await send(await draft("Hiba", 6, 100000));
const redone = await send(ok(await staff.rpc("revise_quote", { p_id: (await read(old)).id })));

const T = en
  ? { summary: "7 quotes · 4 open", noGroup: "No grouping", only: "Only their quotes", draft: "Drafts" }
  : { summary: "7 devis · 4 en cours", noGroup: "Aucun groupe", only: "Ses devis seulement", draft: "Brouillons" };

const s = await open(w, h);
await loginAs(s, base, team.staff);
const go = async (qs) => {
  await s.go(`${base}/admin/quotes?${qs}${qs ? "&" : ""}lang=${LANG}`);
  await s.wait("!!document.querySelector('[data-quotes]')", 20000);
};
const rows = () => s.ev("[...document.querySelectorAll('[data-quotes-table] [data-quote]')].map((e) => e.dataset.quote).join()");
const sectionOf = (n) => s.ev(`document.querySelector('[data-quote="${n}"]')?.closest('[data-view-section]')?.dataset.viewSection ?? null`);
const heading = async (key) => (await s.ev(`document.querySelector('[data-view-section="${key}"] th[scope=rowgroup]')?.textContent ?? ''`)).replace(/[  ]/g, " ");
const param = async (k) => new URL(`${base}${await s.url()}`).searchParams.get(k);
const soon = (js) => s.wait(js, 8000).then(() => true, () => false);
const roomy = async (where) => {
  check(!(await s.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${where}: no sideways scroll`);
  if (!phone) return;
  const small = await s.ev(`[...document.querySelectorAll('[data-only-client], [data-view-bar] button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${where}: every control is 44px to tap (${small.join(", ")})`);
  check(await s.ev("[...document.querySelectorAll('[data-view-table]')].every((e) => e.scrollWidth <= e.clientWidth + 1)"), `${tag} ${where}: the table fits the phone`);
};

// ---- grouped by state, the default
await go(`q=${word}`);
check(await s.ev("document.querySelector('[data-quotes-summary]')?.textContent") === T.summary, `${tag} state: the summary counts all quotes and the open ones`);
check(await s.ev("[...document.querySelectorAll('[data-view-section]')].map((e) => e.dataset.viewSection).join()") === "draft,sent,expired,accepted,refused,replaced", `${tag} state: one section per state, in order`);
for (const [n, key] of [[nadia, "draft"], [redone, "sent"], [karim, "expired"], [lina, "accepted"], [omar, "refused"], [old, "replaced"]])
  check(await sectionOf(n) === key, `${tag} state: ${n} is under ${key} (${await sectionOf(n)})`);
check((await heading("draft")) === `${T.draft}2 · 5 500 MAD`, `${tag} state: a heading gives the count and the total ("${await heading("draft")}")`);
check((await heading("replaced")).endsWith("1 · 1 000 MAD"), `${tag} state: the replaced quote has its own total`);
await roomy("state");
if (shots) await s.shot(`${shots}/quotes-state-${w}-${LANG}.png`);

// ---- a filter from the menu
await s.click("[data-view-filter]");
await s.wait("!!document.querySelector('[role=menuitemcheckbox]')", 4000);
await s.ev(`[...document.querySelectorAll('[role=menuitemcheckbox]')].find((e) => e.textContent.trim() === ${JSON.stringify(T.draft)}).click()`);
check(await soon("new URLSearchParams(location.search).get('f') === 'state:draft'"), `${tag} filter: the address holds it`);
check(await soon("document.querySelectorAll('[data-quotes-table] [data-quote]').length === 2"), `${tag} filter: the drafts only`);
check(await s.ev("!!document.querySelector('[data-view-tab=\"draft\"][aria-current]')"), `${tag} filter: a chip shows it`);
await go(`q=${word}&f=state:expired`);
check(await rows() === karim, `${tag} filter: "expired" finds the sent quote past its date only`);

// ---- no group, from the menu, kept on reload
await go(`q=${word}&sort=-total`);
await s.click("[data-view-display]");
await s.wait("!!document.querySelector('[role=menuitemradio]')", 4000);
await s.ev(`[...document.querySelectorAll('[role=menuitemradio]')].find((e) => e.textContent.trim() === ${JSON.stringify(T.noGroup)}).click()`);
check(await soon("new URLSearchParams(location.search).get('group') === '' && !document.querySelector('[data-view-section]')"), `${tag} none: one plain list, said in the address`);
const before = await rows();
check(before.startsWith([nadia, omar, lina, karim].join()) && before.endsWith(small), `${tag} sort: the largest amount first (${before})`);
await s.go(`${base}${await s.url()}`);
await s.wait("!!document.querySelector('[data-quotes-table] tr[data-view-row]')", 20000);
check(await s.ev("!document.querySelector('[data-view-section]')") && await rows() === before, `${tag} reload: the same view`);

// ---- by client: the heading leads to their quotes only; a replaced version is not added up
await go(`q=${word}&group=client`);
const hiba = await sectionOf(old);
check(hiba === await sectionOf(redone) && hiba !== await sectionOf(karim), `${tag} client: one section per client`);
check((await heading(hiba)).endsWith("2 · 1 000 MAD"), `${tag} client: the replaced version is not counted twice ("${await heading(hiba)}")`);
await roomy("client");
if (shots) await s.shot(`${shots}/quotes-client-${w}-${LANG}.png`);
check(await s.ev(`document.querySelector('[data-only-client="${hiba}"]')?.textContent.trim()`) === T.only, `${tag} client: the heading offers their quotes only`);
await s.click(`[data-only-client="${hiba}"]`);
check(await soon(`new URLSearchParams(location.search).get('f') === 'client:${hiba}'`), `${tag} client: the address holds the client`);
check(await soon("document.querySelectorAll('[data-quotes-table] [data-quote]').length === 2"), `${tag} client: Hiba's two quotes, nothing else`);

// ---- a row opens its quote
await s.click(`[data-quotes-table] tr:has([data-quote="${old}"]) > td:nth-child(3)`);
check(await soon(`location.pathname === '/admin/quotes/${old}'`), `${tag} row: a click anywhere opens the quote`);

// ---- old links land on the same list
for (const [was, f] of [["tab=closed", "state:refused,state:replaced"], ["tab=accepted", "state:accepted"], ["tab=open", "state:draft,state:expired,state:sent"], ["page=2", "state:draft,state:expired,state:sent"]]) {
  await s.go(`${base}/admin/quotes?${was}`);
  await soon("location.search.includes('f=')");
  check(await param("f") === f && await param("tab") === null, `${tag} old link ?${was}: the same quotes (${await param("f")})`);
}
await s.go(`${base}/admin/quotes?tab=closed&q=${word}`);
await soon("!location.search.includes('tab=')");
check(await param("q") === word && await param("f") === null, `${tag} old link with a search: it still looks everywhere`);

check(s.errors.length === 0, `${tag} no console errors${s.errors.length ? `: ${s.errors.slice(0, 2).join(" | ")}` : ""}`);
s.close();
process.exit(done() ? 1 : 0);

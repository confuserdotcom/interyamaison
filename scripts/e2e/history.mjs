// The change history (CON-332): Réglages › Historique tells what the assistant did from what a person
// did on a screen, in fr and en, filters on it, opens the record, and staff cannot open it.
//   npm run db:seed-users && node scripts/db/dev-root.mjs && node scripts/e2e/history.mjs http://localhost:3112 390 844 [screenshots folder]
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const auth = { persistSession: false, autoRefreshToken: false };
const ok = ({ data, error }) => { if (error) throw error; return data; };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth });
const login = createClient(st.API_URL, st.ANON_KEY, { auth });
const { session } = ok(await login.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const as = (headers) => createClient(st.API_URL, st.ANON_KEY, { auth, global: { headers: { Authorization: `Bearer ${session.access_token}`, ...headers } } });

// one client, changed twice by the same person: by hand, then through the assistant
const name = `Historique ${Math.floor(Math.random() * 1e6)}`;
const client = ok(await svc.from("clients").insert({ name, phone: `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}` }).select("id").single()).id;
ok(await as({}).from("clients").update({ notes: "à la main" }).eq("id", client).select("id").single());
ok(await as({ "x-interya-via": "assistant" }).from("clients").update({ notes: "assistant" }).eq("id", client).select("id").single());
const rows = ok(await svc.from("activity").select("id, via").eq("row_id", client).eq("action", "update").order("id"));
check(rows.map((r) => r.via).join() === "screen,assistant", `${tag}: the database wrote down both ways (${rows.map((r) => r.via)})`);
const [hand, helped] = rows.map((r) => `[data-history-row="${r.id}"]`);

const b = await open(w, h);
check(signedIn(await loginAs(b, base)), `${tag}: the owner is signed in`);
const WORDS = { fr: { tag: "via l'assistant", title: "Réglages · Historique", did: "Modification" }, en: { tag: "via the assistant", title: "Settings · History", did: "Changed" } };
for (const lang of ["fr", "en"]) {
  await b.ev(`document.cookie = "adm-lang=${lang}; Path=/admin; SameSite=Lax"`);
  await b.go(`${base}/admin/settings/history`);
  await b.wait("!!document.querySelector('[data-history]')", 15000);
  const t = WORDS[lang], text = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ""`);
  check((await text("h1")).trim() === t.title, `${tag} ${lang}: the page is named (${(await text("h1")).trim()})`);
  check((await text(`${helped} [data-via-tag]`)).trim() === t.tag, `${tag} ${lang}: the assistant's change says "${t.tag}"`);
  check((await text(helped)).includes(name) && (await text(helped)).includes(t.did), `${tag} ${lang}: with the client and what was done`);
  check((await text(hand)).includes(name) && !(await text(`${hand} [data-via-tag]`)), `${tag} ${lang}: the one made by hand has no tag`);
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${lang}: no sideways scroll`);
  if (w < 768) {
    const small = await b.ev("[...document.querySelectorAll('[data-history-filter], [data-history] a, [data-history-next]')].filter(e=>e.getBoundingClientRect().height<43.5).length");
    check(small === 0, `${tag} ${lang}: every link is 44 px high (${small} are not)`);
  }
  if (shots) await b.shot(`${shots}/history-${lang}-${w}.png`);
}

await b.click("[data-history-filter=assistant]");
check(await b.wait("location.search === '?via=assistant' && document.querySelector('[data-history-filter=assistant]').getAttribute('aria-current') === 'page'"), `${tag}: the filter is in the address`);
check(await b.wait("[...document.querySelectorAll('[data-history-row]')].every(e=>e.dataset.via==='assistant')"), `${tag}: only the assistant's changes are left`);
check(await b.ev(`!!document.querySelector('${helped}') && !document.querySelector('${hand}')`), `${tag}: this one is there, the one by hand is not`);
if (shots) await b.shot(`${shots}/history-assistant-${w}.png`);
await b.click(`${helped} a`);
check(await b.wait(`location.pathname === '/admin/clients/${client}'`), `${tag}: the name opens the client`);

// the next page goes on from the last row, with none shown twice
await b.go(`${base}/admin/settings/history`);
const ids = () => b.ev("[...document.querySelectorAll('[data-history-row]')].map(e=>Number(e.dataset.historyRow))");
const first = await ids();
if (await b.ev("!!document.querySelector('[data-history-next]')")) {
  await b.click("[data-history-next]");
  check(await b.wait(`Number(document.querySelector('[data-history-row]')?.dataset.historyRow) < ${first.at(-1)}`), `${tag}: "next" goes on with older changes`);
} else console.log("  (one page of history only: \"next\" not tried)");
for (const bad of ["after=nonsense", "via=forged", "via=constructor"]) {
  await b.go(`${base}/admin/settings/history?${bad}`);
  check((await ids()).length > 0, `${tag}: ?${bad} shows the whole history`);
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
await b.close();

const s = await open(w, h);
await loginAs(s, base, team.staff);
await s.go(`${base}/admin/settings/history`);
check((await s.url()).startsWith("/admin?refuse=1"), `${tag}: staff are refused`);
await s.close();
ok(await svc.from("clients").delete().eq("id", client).select("id"));

process.exit(done() ? 1 : 0);

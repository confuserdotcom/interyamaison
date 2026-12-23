// What the assistant costs (CON-341), in Réglages, "Assistant": today, the month, day by day and per
// person, in dirhams and dollars, in fr and en; the owner changes a cap and it is kept, a cap that
// makes no sense is refused with a reason, a manager reads without changing, staff cannot open it.
// The figures come from calls it writes in the local database and removes; the caps are put back.
//   npm run db:seed-users && node scripts/e2e/assistant-cost.mjs http://localhost:3112 390 844 [screenshots folder]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
if (shots) mkdirSync(shots, { recursive: true });

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
/** as the database's own user: nobody else, the server included, may rewrite the bill or the caps */
const sql = (q) => execFileSync("docker", ["exec", "-i", "supabase_db_site", "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"], { input: q, encoding: "utf8" }).trim();
const { user } = ok(await createClient(st.API_URL, st.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
const staffId = user.id;

// one task a day for 12 days, then today's, most of each read from the cache
const TITLE = `Coûts e2e ${process.pid}`;
sql(`with c as (insert into assistant_conversations (owner_id, title, model, prompt_version) select '${staffId}', '${TITLE}', 'claude-opus-5-6', d::text from generate_series(0, 12) d returning id, prompt_version::int as d)
  insert into assistant_usage (at, person_id, conversation_id, model, state, cost_microusd, input_tokens, cache_read_tokens, output_tokens)
  select now() - d * interval '1 day', '${staffId}', id, 'claude-opus-5-6', 'settled', 90000 + d * 11000, 900, 9100, 400 from c`);

const CAPS = "person_day_cents, company_day_cents, month_cents, mad_per_usd_c, version";
const caps = async () => ok(await svc.from("assistant_settings").select(CAPS).eq("id", 1).single());
const start = await caps();
const WORDS = {
  fr: { title: "Réglages · Assistant", spend: "Dépenses", save: "Enregistré.", over: "mettez au plus" },
  en: { title: "Settings · Assistant", spend: "Spending", save: "Saved.", over: "at most" },
};
const field = (n) => `[data-cap="${n}"]`;
const shown = (n) => `document.querySelector('${field(n)}').value.replace(',', '.')`;

const b = await open(w, h);
let typed = null;
try {
  check(signedIn(await loginAs(b, base, team.owner)), `${tag}: the owner is signed in`);
  for (const lang of ["fr", "en"]) {
    const t = WORDS[lang], text = (sel) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.textContent?.trim() ?? ""`);
    await b.ev(`document.cookie = "adm-lang=${lang}; Path=/admin; SameSite=Lax"`);
    await b.go(`${base}/admin/settings/assistant`);
    check(await b.wait("!!document.querySelector('[data-assistant-cost]')", 15000) && (await text("h1")) === t.title, `${tag} ${lang}: the page opens (${await text("h1")})`);
    check((await text("[data-section=assistant-spend] h2")) === t.spend, `${tag} ${lang}: the spending comes first`);
    const today = await text("[data-stat=today]");
    check(/\d/.test(today) && /\bDH\b/.test(today) && /\$/.test(today), `${tag} ${lang}: today in dirhams and dollars (${today})`);
    check(!!(await text("[data-stat=month]")) && !!(await text("[data-stat=task]")) && /%/.test(await text("[data-stat=cache]")), `${tag} ${lang}: the month, a task, and the cache`);
    check((await text(`[data-person-cost="${staffId}"]`)).includes("DH"), `${tag} ${lang}: each person has a line`);
    check(await b.wait("[...document.querySelectorAll('[data-chart=assistant-days] svg :is(path, rect)')].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 2 && r.width > 2 && r.width < 60; }).length >= 12"), `${tag} ${lang}: the chart has a bar for each day of use`);
    // the axis labels ran into each other on a phone, over a plot 40 px high
    const chart = await b.ev(`(() => { const f = document.querySelector('[data-chart=assistant-days]'); const r = [...f.querySelectorAll('.text-chart-label')].map((e) => e.getBoundingClientRect()).sort((a, b) => a.x - b.x); return { h: f.querySelector('svg').getBoundingClientRect().height, n: r.length, clash: r.some((x, i) => i && x.left < r[i - 1].right + 4) }; })()`);
    check(chart.h >= 120 && chart.n >= 3 && !chart.clash, `${tag} ${lang}: the chart is high enough to read and its dates stay apart (${JSON.stringify(chart)})`);
    check((await b.ev("document.querySelectorAll('[data-cost-alert]').length")) <= 3, `${tag} ${lang}: one line per kind of alert at most`);
    check((await b.ev("document.querySelectorAll('[data-chart=assistant-days] tbody tr').length")) >= 12, `${tag} ${lang}: with its numbers in a table`);
    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${lang}: no sideways scroll`);
    if (w < 768) {
      const small = await b.ev("[...document.querySelectorAll('[data-caps] input:not([type=hidden]):not([aria-hidden=true]), [data-caps] button, [data-assistant-cost] summary')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).length");
      check(small === 0, `${tag} ${lang}: everything to touch is 44 px high (${small} are not)`);
    }
    if (shots) { await b.wait("false", 3000); await b.shot(`${shots}/assistant-cost-${lang}-${w}.png`, { full: true }); }
  }

  // the page is in English now: a dot, then the French comma
  const save = async (name, value, lang) => {
    await b.fill(field(name), value);
    await b.key("Tab");
    await b.click("[data-save]");
    const saved = await b.wait(`document.querySelector('[data-caps] .alert')?.textContent.includes(${JSON.stringify(WORDS[lang].save)})`, 10000);
    if (saved) typed = (await caps()).version;
    return saved;
  };
  check(await save("person", "1.50", "en") && (await caps()).person_day_cents === 150 && (await b.ev(shown("person"))) === "1.5", `${tag}: a cap typed 1.50 is saved and stays on screen (${(await caps()).person_day_cents})`);
  await b.fill(field("person"), "900");
  await b.key("Tab");
  await b.click("[data-save]");
  check(await b.wait(`document.querySelector('[data-caps]').textContent.includes(${JSON.stringify(WORDS.en.over)})`, 10000) && (await caps()).person_day_cents === 150, `${tag}: a person's cap above the workshop's is refused, with the reason`);
  if (shots) await b.shot(`${shots}/assistant-cost-refused-${w}.png`, { full: true });
  await b.ev(`document.cookie = "adm-lang=fr; Path=/admin; SameSite=Lax"`);
  await b.go(`${base}/admin/settings/assistant`);
  await b.wait(`!!document.querySelector('${field("rate")}')`, 15000);
  check(await save("rate", "9,85", "fr") && (await caps()).mad_per_usd_c === 985, `${tag}: a rate typed 9,85 is saved (${(await caps()).mad_per_usd_c})`);
  const errors = b.errors.filter((e) => !/_vercel/.test(e));
  check(errors.length === 0, `${tag}: no script errors${errors.length ? ` (${errors[0]})` : ""}`);

  const m = await open(w, h);
  try {
    await loginAs(m, base, team.manager);
    await m.go(`${base}/admin/settings/assistant`);
    check(await m.wait("!!document.querySelector('[data-caps-readonly]')", 15000) && await m.ev("!document.querySelector('[data-caps] [data-save]') && [...document.querySelectorAll('[data-cap]')].length === 4 && [...document.querySelectorAll('[data-cap]')].every((e) => e.disabled)"), `${tag}: a manager reads the caps and cannot change them`);
    check(await m.ev("!!document.querySelector('[data-stat=month]')"), `${tag}: and sees the spending`);
    if (shots) await m.shot(`${shots}/assistant-cost-manager-${w}.png`, { full: true });
  } finally { m.close(); }
  const s = await open(w, h);
  try {
    await loginAs(s, base, team.staff);
    await s.go(`${base}/admin/settings/assistant`);
    check(await s.ev("!document.querySelector('[data-assistant-cost]')"), `${tag}: staff cannot open it`);
  } finally { s.close(); }
} finally {
  b.close();
  // the caps as they were, unless someone else saved meanwhile
  if (typed !== null && (await caps()).version === typed) sql(`update assistant_settings set person_day_cents = ${start.person_day_cents}, company_day_cents = ${start.company_day_cents}, month_cents = ${start.month_cents}, mad_per_usd_c = ${start.mad_per_usd_c} where id = 1`);
  sql(`delete from assistant_usage where conversation_id in (select id from assistant_conversations where title = '${TITLE}'); delete from assistant_conversations where title = '${TITLE}'`);
}
process.exit(done() ? 1 : 0);

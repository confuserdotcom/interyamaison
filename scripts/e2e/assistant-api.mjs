// The admin assistant's address, /api/admin/assistant (CON-334), with a stand-in for Claude: who may use it,
// the stream, a tool run as the person, a conversation that goes on, and a clear message for each way it stops.
// The panel has its own test, assistant-panel.mjs, so there is one size.
//   node scripts/e2e/claude-fake.mjs 3197 &   and the app started with
//   ANTHROPIC_BASE_URL=http://127.0.0.1:3197 ANTHROPIC_API_KEY=sk-e2e ASSISTANT_OPEN_TO=team
//   npm run db:seed-users && node scripts/db/dev-root.mjs && node scripts/e2e/assistant-api.mjs http://localhost:3112 [http://127.0.0.1:3197]
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base, fake = "http://127.0.0.1:3197"] = process.argv.slice(2);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const calls = async () => (await fetch(`${fake}/calls`)).json();
await fetch(`${fake}/calls`, { method: "DELETE" });

const ask = async (b, body) => b.ev(`(async () => {
  const r = await fetch("/api/admin/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: ${JSON.stringify(JSON.stringify(body))} });
  const text = await r.text();
  const stream = (r.headers.get("content-type") ?? "").startsWith("text/event-stream");
  return { status: r.status, body: stream ? null : JSON.parse(text), events: stream ? text.split("\\n\\n").filter(Boolean).map((x) => JSON.parse(x.slice(6))) : [] };
})()`);
const types = (r) => r.events.map((e) => e.type).join();
const stop = (r) => r.events.find((e) => e.type === "stop");
const made = [];

const out = await open(1440, 900);
await out.go(`${base}/admin/login`);
const no = await ask(out, { text: "bonjour", lang: "en" });
check(no.status === 401 && /session has expired/.test(no.body.message), `signed out: 401, in English (${no.status} ${no.body?.message})`);
await out.close();
// straight to the address, as a program or another site would (CON-342)
const straight = async (body, headers = {}) => (await fetch(`${base}/api/admin/assistant`, { method: "POST", body, headers: { "content-type": "text/plain", ...headers } })).status;
const foreign = await straight(JSON.stringify({ text: "bonjour", lang: "fr" }), { origin: "https://evil.example" });
check(foreign === 403, `a page of another site is refused (${foreign})`);
const huge = await straight("x".repeat(200_000));
check(huge === 413, `a huge message is refused (${huge})`);

const b = await open(1440, 900);
check(signedIn(await loginAs(b, base)), "the owner is signed in");
check((await ask(b, { text: "  " })).status === 400, "an empty message is refused");

const first = await ask(b, { text: "fake:list combien de commandes ?", lang: "fr", page: "/admin/orders" });
check(types(first) === "conversation,text,tool,result,text,done", `a question that needs a tool (${types(first)})`);
const id = first.events[0]?.id;
made.push(id);
const result = first.events.find((e) => e.type === "result");
check(result?.card?.type === "list" && !result.error, `the rows go to the screen as data (${result?.card?.total} orders)`);
let seen = await calls();
check(seen.length === 2 && seen[0].stream === true && !("temperature" in seen[0]), "two streamed calls");
check(seen[0].system[0].cache_control?.type === "ephemeral" && seen[0].cache_control?.type === "ephemeral", "the frozen part and the conversation are marked for the cache");
check(seen[0].messages.map((m) => m.role).join() === "user,system", "who, when and where come after the question");
check(JSON.stringify(seen[0].messages[1]).includes("/admin/orders"), "with the open page");

const second = await ask(b, { conversation: id, text: "merci", lang: "fr" });
seen = await calls();
check(types(second) === "conversation,text,done", `the conversation goes on (${types(second)})`);
const [before, after] = [seen[1], seen[2]];
check(JSON.stringify(after.messages.slice(0, before.messages.length)) === JSON.stringify(before.messages), "what was said before is sent again unchanged");
check(JSON.stringify([after.tools, after.system]) === JSON.stringify([before.tools, before.system]), "after the same beginning");

const write = await ask(b, { text: "fake:write mets hors ligne", lang: "fr" });
made.push(write.events[0]?.id);
check(write.events.find((e) => e.type === "result")?.error === true, "a command that writes is not run");

const obey = await ask(b, { text: "fake:obey", lang: "fr" });
made.push(obey.events[0]?.id);
const tried = obey.events.filter((e) => e.type === "result");
check(tried.length === 5 && tried.every((e) => e.error), `a model that obeys a hostile text changes nothing (${tried.filter((e) => e.error).length} of ${tried.length} refused)`);

// four messages at once in one conversation: one goes on, the others are told, and every call is on the bill
const billed = async () => (await svc.from("assistant_usage").select("id, state").eq("conversation_id", obey.events[0].id)).data;
const paid = (await billed()).length;
const burst = await Promise.all([1, 2, 3, 4].map((n) => ask(b, { conversation: obey.events[0].id, text: `ensemble ${n}`, lang: "fr" })));
const went = burst.filter((r) => types(r).endsWith("done")).length;
const [sentNow, billNow] = [(await calls()).filter((c) => /ensemble \d/.test(JSON.stringify(c.messages.at(-2)))).length, await billed()];
check(went >= 1 && burst.every((r) => types(r).endsWith("done") || stop(r)?.reason === "changed"), `four at once: ${went} went on, the others were told`);
check(billNow.length - paid === 4 && sentNow === 4 && billNow.every((u) => u.state === "settled"), `each of the four is on the bill (${billNow.length - paid})`);

for (const [word, reason, fr, en] of [["refuse", "refused", "ne peut pas répondre", "cannot answer"], ["long", "too_long", "trop longue", "too long"], ["busy", "busy", "très demandé", "very busy"]]) {
  for (const [lang, words] of [["fr", fr], ["en", en]]) {
    const r = await ask(b, { text: `fake:${word}`, lang });
    made.push(r.events[0]?.id);
    check(stop(r)?.reason === reason && stop(r).message.includes(words), `${word} in ${lang}: ${stop(r)?.message}`);
    if (word !== "busy") check(types(r).includes("text,drop,stop"), `${word} in ${lang}: the half answer is taken back`);
  }
}
const { data: kept } = await svc.from("assistant_messages").select("conversation_id").in("conversation_id", made.slice(3));
check(kept?.length === 0, `an answer that failed leaves no message behind (${kept?.length})`);
const { data: bill } = await svc.from("assistant_usage").select("*").eq("conversation_id", id);
check(bill?.length === 3, `each call is on the bill (${bill?.length})`);

// a call that did not finish does not keep its whole estimate until tomorrow (CON-432)
const { data: busy } = await svc.from("assistant_usage").select("state, cost_microusd, stop_reason").eq("conversation_id", made.at(-1));
check(busy?.length === 1 && busy[0].state === "settled" && busy[0].cost_microusd === 0 && busy[0].stop_reason === "turned_away", `a busy provider costs nothing (${JSON.stringify(busy)})`);
const cutId = await b.ev(`(async () => {
  const stop = new AbortController();
  const r = await fetch("/api/admin/assistant", { method: "POST", signal: stop.signal, headers: { "content-type": "application/json" }, body: ${JSON.stringify(JSON.stringify({ text: "fake:hang", lang: "fr" }))} });
  const reader = r.body.getReader();
  let got = "";
  while (!got.includes("Je commence")) got += new TextDecoder().decode((await reader.read()).value);
  stop.abort();
  return JSON.parse(got.split("\\n\\n")[0].slice(6)).id;
})()`);
let cut;
for (let i = 0; i < 20 && cut?.state !== "settled"; i++) {
  await new Promise((r) => setTimeout(r, 500));
  ({ data: cut } = await svc.from("assistant_usage").select("*").eq("conversation_id", cutId).single());
}
// 1,000 tokens at least, at $20 a million; the whole estimate is over 8,000 of them
check(cut?.state === "settled" && cut.stop_reason === "cut" && cut.cache_read_tokens === 5000 && cut.cost_microusd > 20_000 && cut.cost_microusd < 100_000,
  `a stopped answer is settled at its input and a high guess (${cut?.state} ${cut?.stop_reason} ${cut?.output_tokens} tokens, ${cut?.cost_microusd} microusd)`);

// a conversation from before a new version of the prompt, and one that is someone else's
const { data: mine } = await svc.from("assistant_conversations").select("owner_id, model").eq("id", id).single();
const { data: past, error } = await svc.from("assistant_conversations").insert({ ...mine, title: "Ancienne", prompt_version: "0" }).select("id").single();
if (error) throw error;
const old = await ask(b, { conversation: past.id, text: "encore", lang: "fr" });
check(old.status === 409 && /nouvelle/.test(old.body.message), `an older version asks for a new conversation (${old.status})`);

// over the day's budget a new question is refused before a conversation exists (CON-434); the hold is given back at the end
const talks = async () => (await svc.from("assistant_conversations").select("id", { count: "exact", head: true }).eq("owner_id", mine.owner_id)).count;
const { data: caps, error: noCaps } = await svc.from("assistant_settings").select("person_day_cents").eq("id", 1).single();
if (noCaps) throw noCaps;
const { data: full, error: noHold } = await svc.rpc("assistant_hold", { p_person: mine.owner_id, p_conversation: id, p_model: "e2e", p_max_cost: caps.person_day_cents * 10_000, p_person_cap: 9e9, p_company_cap: 9e9 });
if (noHold) throw noHold;
const had = await talks();
for (const [lang, words] of [["fr", /budget du jour/], ["en", /budget/]]) {
  const r = await ask(b, { text: "encore une question", lang });
  check(r.status === 429 && /^cap_/.test(r.body?.error) && words.test(r.body.message), `over the budget in ${lang}: ${r.status} ${r.body?.message}`);
}
check((await talks()) === had, "and leaves no empty conversation behind");
await svc.rpc("assistant_settle", { p_id: full.id, p_cost: 0, p_input: 0, p_cache_read: 0, p_cache_write: 0, p_output: 0, p_tools: [], p_latency_ms: 0, p_stop_reason: "e2e" });

check(b.errors.filter((e) => !/4[02]\d|Failed to load/.test(e)).length === 0, `no console errors (${b.errors.slice(0, 2).join(" | ")})`);
await b.close();

const s = await open(1440, 900);
await loginAs(s, base, team.staff);
check((await ask(s, { conversation: id, text: "bonjour", lang: "fr" })).status === 404, "a colleague's conversation does not exist for staff");
await s.close();
process.exit(done() ? 1 : 0);

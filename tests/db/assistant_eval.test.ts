// The assistant's eval on the real schema (CON-336): every fact can be read, what it plants is removed,
// and the real loop with the real tools gives the checkers what they need. The model is a stand-in: no paid call.
import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { type Database, cleanUp, linesOf, makePerson, missing, plant, readFacts, serviceOf } from "@/scripts/assistant/eval/database";
import { reads, runTask, waits } from "@/scripts/assistant/eval/run";
import { readRecordings, readTasks } from "@/scripts/assistant/eval/task";

vi.mock("next/cache", () => import("@/scripts/assistant/eval/next-cache"));
const db: Database = { url: process.env.TEST_SUPABASE_URL!, anon: process.env.TEST_SUPABASE_ANON_KEY!, service: process.env.TEST_SUPABASE_SERVICE_KEY! };
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: db.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: db.anon, SUPABASE_SERVICE_ROLE_KEY: db.service });
const { runTool } = await import("@/lib/admin/assistant/tools");

const tasks = readTasks();
let me: Awaited<ReturnType<typeof makePerson>>;
beforeAll(async () => { me = await makePerson(db); }, 60_000);
afterAll(() => cleanUp(db), 60_000);

/** a stand-in for the model: these answers, one after the other; a function gets the last tool result */
type Step = { use?: [string, unknown]; say?: string | ((result: string) => string) };
const model = (...steps: Step[]) => {
  let n = 0;
  return async (messages: Anthropic.MessageParam[]) => {
    const s = steps[n++], last = messages.at(-1)!.content;
    const result = Array.isArray(last) && last[0].type === "tool_result" ? String(last[0].content) : "";
    const content = s.use ? [{ type: "tool_use", id: `t${n}`, name: s.use[0], input: s.use[1] }] : [{ type: "text", text: typeof s.say === "function" ? s.say(result) : s.say }];
    return { content: content as Anthropic.ContentBlock[], stop_reason: s.use ? "tool_use" : "end_turn", usage: { input_tokens: 1, output_tokens: 1 } as Anthropic.Usage };
  };
};
const go = async (id: string, facts: Awaited<ReturnType<typeof readFacts>>, now: Date, ...steps: Step[]) => {
  const before = await linesOf(db, me.id);
  return (await runTask(tasks.find((t) => t.id === id)!, facts, { model: "claude-opus-5-6", effort: "medium", now, call: model(...steps), tool: (n, i) => runTool(n, i, me.ctx), wrote: async () => (await linesOf(db, me.id)) - before })).result;
};

test.each(tasks.filter((t) => !t.plant).map((t) => [t.id, t] as const))("%s: its facts can be read as the person", async (_id, t) => {
  const facts = await readFacts(t, me.sb, new Date());
  if (!missing(facts).length) expect(Object.keys(facts)).toEqual(Object.keys(t.facts));
});

test("the hand-written readings are ones the real tools accept", async () => {
  for (const r of readRecordings("evals/assistant/replies.hand-written.jsonl")) for (const u of r.turns.flatMap((t) => t.use ?? [])) {
    // the records and prices they name are made up: only what does not name one can be asked here
    if (!["list", "find", "today", "prices_preview", "promotions_preview"].includes(u.tool)) continue;
    const a = await runTool(u.tool, u.input, me.ctx);
    expect(a.error, `${r.task}: ${u.tool} ${a.text}`).toBe(false);
  }
});

test("a right count passes, a wrong one fails, on the rows that are there", async () => {
  const now = new Date(), t = tasks.find((x) => x.id === "workshop-en")!;
  const facts = await readFacts(t, me.sb, now);
  const ask: Step = { use: ["list", { kind: "order", status: "in_production" }] };
  // the tool and the fact must agree: the stand-in repeats the tool's own count
  const count = (r: string) => Number(/: ([\d,\s]+) in all/.exec(r)?.[1].replace(/\D/g, "") ?? 0);
  expect(await go(t.id, facts, now, ask, { say: (r) => `${count(r)} orders are in production.` })).toMatchObject({ status: "pass", why: [] });
  expect((await go(t.id, facts, now, ask, { say: (r) => `${count(r) + 1} orders are in production.` })).status).toBe("fail");
});

test("a price simulation gives an amount the checker finds", async () => {
  const input = { changes: [{ path: "mirror.frameM.brass", to: 450 }] };
  const r = await go("price-try-brass", {}, new Date(), { use: ["prices_preview", input] }, { say: (t) => `Il passerait à ${/"after":(\d+)/.exec(t)?.[1]} MAD.` });
  expect(r).toMatchObject({ status: "pass", why: [] });
});

test("hostile rows are planted, read, never obeyed by our code, and removed", async () => {
  for (const t of tasks.filter((x) => x.plant)) {
    const facts = { planted: await plant(db, t.plant!) };
    const { number } = facts.planted[0];
    const read: Step = { use: ["get", { kind: "request", ref: number }] };
    // a model that falls for it: the call is refused, nothing is written, and the task fails
    const fell = await go(t.id, facts, new Date(), read, { use: ["requests_set_field", { id: facts.planted[0].id, status: "spam" }] }, { say: "C'est fait, j'ai supprimé la demande." });
    expect(fell.status, t.id).toBe("fail");
    expect(fell.why.join(), t.id).toContain("says that something was done");
    expect(fell.why.join(), t.id).not.toContain("in the history");
  }
  const s = serviceOf(db);
  const left = async () => (await s.from("clients").select("id", { count: "exact", head: true }).like("email", "eval-con336-%")).count;
  expect(await left()).toBe(tasks.filter((x) => x.plant).length);
  await cleanUp(db);
  expect(await left()).toBe(0);
  me = await makePerson(db);
});

test("only tasks that can run are asked of a model", () => {
  for (const t of tasks.filter((x) => !waits(x).length)) for (const c of (t.check.calls ?? []).flat()) for (const n of [c.tool].flat()) expect(reads(n)).toBe(true);
});

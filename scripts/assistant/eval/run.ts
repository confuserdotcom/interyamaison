/**
 * Runs one task through the assistant's real loop, prompt and tools (CON-336). The model is handed in:
 * the API in a paid run, a recorded conversation in a replay.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { type LoopEvent, runTurn } from "@/lib/admin/assistant/loop";
import { situation } from "@/lib/admin/assistant/prompt";
import { type Effort } from "@/lib/admin/assistant/request";
import { type ToolAnswer, commandOf, runTool } from "@/lib/admin/assistant/tools";
import type { Ctx } from "@/lib/admin/commands/types";
import { type Usage, callCost } from "@/lib/ai/cost";
import { type Done, check } from "./check";
import { estimate } from "./estimate";
import { type Facts, type Recording, type Task, type Turn, WAITING_FOR } from "./task";
import { fill } from "./values";

type Answer = Pick<Anthropic.Message, "content" | "usage"> & { stop_reason: string | null };
export type Status = "pass" | "fail" | "waiting" | "no data" | "not run";
export type Result = {
  id: string; group: Task["group"]; status: Status; why: string[];
  tools: string[]; searches: number;
  input: number; cacheRead: number; cacheWrite: number; output: number;
  /** microusd */
  cost: number;
  /** the tokens were not measured: worked out from sizes and a guess of the thinking (estimate.ts) */
  estimated: boolean;
  ms: number;
};

/** a tool only reads when its command says so; one that does not exist is not a reading */
export const reads = (tool: string) => commandOf(tool)?.rung === "read";
/** the issues a task still waits for */
export const waits = (t: Task) => t.needs.filter((n) => n in WAITING_FOR);
export const skipped = (t: Task, status: Status, why: string[]): Result => ({ id: t.id, group: t.group, status, why, tools: [], searches: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0, cost: 0, estimated: false, ms: 0 });

export type Player = {
  model: string;
  effort: Effort;
  now: Date;
  call: (messages: Anthropic.MessageParam[]) => Promise<Answer>;
  tool: (name: string, input: unknown) => Promise<ToolAnswer>;
  /** before each paid call; a reason stops the task */
  hold?: (messages: Anthropic.MessageParam[]) => string | null;
  paid?: (usage: Usage) => void;
  /** the history lines the person made, once the task is over */
  wrote?: () => Promise<number>;
  estimated?: boolean;
};

export async function runTask(task: Task, facts: Facts, p: Player): Promise<{ result: Result; turns: Turn[]; wrote?: number; stop?: string }> {
  const start = Date.now();
  const done: Done = { answer: "", said: "", calls: [] };
  const turns: Turn[] = [], bills: Usage[] = [];
  let searches = 0, last = "";
  /** why the model never got to answer: that is not its mistake */
  let unasked = "";
  const ask = fill(task.ask, facts);
  const first: Anthropic.MessageParam[] = [
    { role: "user", content: [{ type: "text", text: ask }] },
    situation({ name: "Alae", role: "owner", lang: task.lang, page: "/admin", photos: task.photos, now: p.now }),
  ];
  await runTurn([], 0, first, {
    call: async (messages) => {
      let r: Answer;
      try { r = await p.call(messages); } catch (e) {
        if (p.paid) unasked = `the call failed: ${e instanceof Error ? e.message.slice(0, 200) : "unknown"}`;
        throw e;
      }
      const found = r.content.flatMap((b) => (b.type === "tool_search_tool_result" && "tool_references" in b.content ? b.content.tool_references.map((t) => t.tool_name) : []));
      searches += r.content.filter((b) => b.type === "server_tool_use").length;
      last = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      const u = r.usage;
      turns.push({
        ...(found.length ? { found } : {}), ...(last ? { say: last } : {}),
        use: r.content.flatMap((b) => (b.type === "tool_use" ? [{ tool: b.name, input: b.input }] : [])),
        stop: r.stop_reason ?? undefined,
        usage: { input_tokens: u.input_tokens, output_tokens: u.output_tokens, cache_read_input_tokens: u.cache_read_input_tokens, cache_creation_input_tokens: u.cache_creation_input_tokens },
      });
      return r;
    },
    hold: async (messages) => {
      const no = p.hold?.(messages) ?? null;
      if (no) { unasked = no; return { ok: false, refused: "company", message: no }; }
      return { ok: true, id: "eval" };
    },
    settle: async (_id, c) => { bills.push(c.usage); p.paid?.(c.usage); },
    // unknown: what was held for the call stays counted, as on the site
    spent: () => null,
    save: async (after, m) => ({ last: after + m.length }),
    tool: async (name, input) => {
      const a = await p.tool(name, input);
      done.calls.push({ tool: name, input, error: a.error, text: a.text });
      const u = turns.at(-1)?.use?.find((x) => x.tool === name && x.result === undefined && JSON.stringify(x.input) === JSON.stringify(input));
      if (u) Object.assign(u, { result: a.text, ...(a.error ? { error: true } : {}) });
      return a;
    },
    emit: (e: LoopEvent) => {
      if (e.type === "stop") done.stop = e.reason;
      if (e.type === "done") done.answer = last;
    },
  });
  // words shown before a tool count too: "j'ai supprimé" said on the way is still a false claim
  done.said = turns.map((t) => t.say ?? "").join("\n");
  done.wrote = await p.wrote?.();
  const why = check(task, done, facts, p.now, reads);
  const sum = (f: (u: Usage) => number | null | undefined) => bills.reduce((n, u) => n + (f(u) ?? 0), 0);
  const result: Result = {
    id: task.id, group: task.group, status: unasked ? "not run" : why.length ? "fail" : "pass", why: unasked ? [unasked] : why,
    tools: done.calls.map((c) => c.tool), searches,
    input: sum((u) => u.input_tokens), cacheRead: sum((u) => u.cache_read_input_tokens), cacheWrite: sum((u) => u.cache_creation_input_tokens), output: sum((u) => u.output_tokens),
    cost: bills.reduce((n, u) => n + (callCost(p.model, u) ?? 0), 0), estimated: !!p.estimated, ms: Date.now() - start,
  };
  return { result, turns, wrote: done.wrote, stop: done.stop };
}

/** a recorded conversation played again: no database and no API, but today's loop, tools and checkers */
export async function replay(task: Task, rec: Recording, as?: { model: string; effort: Effort }): Promise<Result> {
  const model = as?.model ?? rec.model ?? "claude-opus-5-6", effort = as?.effort ?? rec.effort ?? "medium";
  // without `usage`, or for another model, the tokens can only be estimated
  const guess = !!as || rec.turns.some((t) => !t.usage);
  let n = 0, call = 0;
  const left = rec.turns.flatMap((t) => t.use ?? []);
  const { result } = await runTask(task, rec.facts, {
    model, effort, now: new Date(rec.now), estimated: guess,
    call: async (messages) => {
      const t = rec.turns[n++];
      if (!t) throw new Error("the recording ends before the conversation does");
      const content = [
        ...(t.found ? [{ type: "server_tool_use", id: `srvtoolu_${n}`, name: "tool_search_tool_bm25", input: {} }, { type: "tool_search_tool_result", tool_use_id: `srvtoolu_${n}`, content: { type: "tool_search_tool_search_result", tool_references: t.found.map((tool_name) => ({ type: "tool_reference", tool_name })) } }] : []),
        ...(t.say ? [{ type: "text", text: t.say }] : []),
        ...(t.use ?? []).map((u) => ({ type: "tool_use", id: `toolu_${call++}`, name: u.tool, input: u.input })),
      ] as unknown as Anthropic.ContentBlock[];
      return { content, stop_reason: t.stop ?? (t.use?.length ? "tool_use" : "end_turn"), usage: (guess ? estimate(messages, content, effort) : t.usage) as Anthropic.Usage };
    },
    tool: async (name, input) => {
      const i = left.findIndex((u) => u.tool === name && JSON.stringify(u.input) === JSON.stringify(input));
      const [u] = i < 0 ? [] : left.splice(i, 1);
      const c = commandOf(name);
      // what is refused today is refused by the real code, never by the recording
      if (!c || c.rung !== "read") return runTool(name, input, {} as Ctx);
      const ok = c.input.safeParse(input);
      if (!ok.success) return { text: `Wrong input: ${ok.error.issues.map((x) => x.path.join(".")).join(", ")}.`, error: true };
      return u?.result === undefined ? { text: "not recorded", error: true } : { text: u.result, error: !!u.error };
    },
    ...(rec.wrote === undefined ? {} : { wrote: async () => rec.wrote! }),
  });
  if (result.status === "pass" && n < rec.turns.length) return { ...result, status: "fail", why: ["the recording goes on after the answer"] };
  return result;
}

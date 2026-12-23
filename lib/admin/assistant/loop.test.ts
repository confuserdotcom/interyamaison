import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT } from "@/lib/admin/i18n/en/assistant";
import { type LoopDeps, type LoopEvent, MAX_CALLS, STOPPED, promptTokens, runTurn, stopFor } from "./loop";

type Answer = Awaited<ReturnType<LoopDeps["call"]>>;
const usage = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } as Anthropic.Usage;
const answer = (stop_reason: string, content: unknown[]): Answer => ({ stop_reason, content: content as Anthropic.ContentBlock[], usage });
const text = (t: string) => ({ type: "text", text: t });
const use = (id: string, name = "list") => ({ type: "tool_use", id, name, input: { kind: "order" } });
const turn: Anthropic.MessageParam[] = [{ role: "user", content: "combien ?" }, { role: "system", content: "situation" }];

function setup(answers: (Answer | Error)[], over: Partial<LoopDeps> = {}) {
  const events: LoopEvent[] = [];
  const stored: Anthropic.MessageParam[] = [];
  const sent: Anthropic.MessageParam[][] = [];
  const d = {
    call: vi.fn(async (m: Anthropic.MessageParam[], onText: (s: string) => void) => {
      sent.push([...m]);
      const a = answers.shift()!;
      if (a instanceof Error) throw a;
      for (const b of a.content) if (b.type === "text") onText(b.text);
      return a;
    }),
    spent: vi.fn((): ReturnType<LoopDeps["spent"]> => null),
    hold: vi.fn(async () => ({ ok: true as const, id: "u1" })),
    settle: vi.fn(async () => {}),
    save: vi.fn(async (after: number, m: Anthropic.MessageParam[]) => { expect(after).toBe(stored.length); stored.push(...m); return { last: stored.length }; }),
    tool: vi.fn(async () => ({ text: "3 in all", error: false })),
    emit: (e: LoopEvent) => events.push(e),
    ...over,
  } satisfies LoopDeps;
  return { d, events, stored, sent };
}
const stopOf = (e: LoopEvent[]) => e.find((x) => x.type === "stop");

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("one turn of the assistant (CON-334)", () => {
  it("answers, and saves the question with the answer", async () => {
    const s = setup([answer("end_turn", [text("Trois.")])]);
    await runTurn([], 0, turn, s.d);
    expect(s.events).toEqual([{ type: "text", text: "Trois." }, { type: "done", last: 3 }]);
    expect(s.stored.map((m) => m.role)).toEqual(["user", "system", "assistant"]);
  });

  it("runs tools, then goes on; every earlier message is sent again unchanged", async () => {
    const s = setup([answer("tool_use", [use("a"), use("b")]), answer("end_turn", [text("Trois.")])]);
    await runTurn([], 0, turn, s.d);
    expect(s.d.tool).toHaveBeenCalledTimes(2);
    expect(s.sent[1].slice(0, s.sent[0].length)).toEqual(s.sent[0]);
    const results = s.sent[1].at(-1)!.content as Anthropic.ToolResultBlockParam[];
    expect(results.map((r) => r.tool_use_id)).toEqual(["a", "b"]);
    // the screen gets the input too, to read the same rows again without a call (CON-335)
    expect(s.events).toContainEqual({ type: "tool", id: "a", name: "list", input: { kind: "order" } });
    expect(s.d.save).toHaveBeenCalledTimes(2);
    expect(s.d.hold).toHaveBeenCalledTimes(2);
  });

  it("goes on after pause_turn without adding a message of ours", async () => {
    const s = setup([answer("pause_turn", [text("…")]), answer("end_turn", [text("Oui.")])]);
    await runTurn([], 0, turn, s.d);
    expect(s.sent[1].at(-1)!.role).toBe("assistant");
    expect(s.d.save).toHaveBeenCalledTimes(1);
  });

  it.each([["max_tokens", "too_long"], ["refusal", "refused"], ["model_context_window_exceeded", "conversation_full"], ["something_new", "failed"]] as const)(
    "drops an answer that ended with %s: nothing runs, nothing is kept", async (reason, stop) => {
      const s = setup([answer(reason, [text("Je"), use("a")])]);
      await runTurn([], 0, turn, s.d);
      expect(s.d.tool).not.toHaveBeenCalled();
      expect(s.d.save).not.toHaveBeenCalled();
      expect(s.d.settle).toHaveBeenCalledOnce();
      expect(s.events.slice(-2)).toEqual([{ type: "drop" }, { type: "stop", reason: stop, message: STOPPED[stop] }]);
    });

  it("asks once more when a tool's input broke its schema, not twice", async () => {
    const s = setup([answer("schema_enforcement_failed", []), answer("schema_enforcement_failed", [])]);
    await runTurn([], 0, turn, s.d);
    expect(s.d.call).toHaveBeenCalledTimes(2);
    expect(stopOf(s.events)).toMatchObject({ reason: "failed" });
  });

  it.each([["person", "cap_person"], ["company", "cap_company"], ["unavailable", "unavailable"]] as const)("does not call when the caps say no (%s)", async (refused, reason) => {
    const s = setup([], { hold: async () => ({ ok: false, refused, message: "budget" }) });
    await runTurn([], 0, turn, s.d);
    expect(s.d.call).not.toHaveBeenCalled();
    expect(s.events).toEqual([{ type: "stop", reason, message: "budget" }]);
  });

  it("says the provider is down, and leaves the money held when the usage is unknown", async () => {
    const s = setup([Object.assign(new Error("overloaded"), { status: 529 })]);
    await runTurn([], 0, turn, s.d);
    expect(stopOf(s.events)).toMatchObject({ reason: "busy" });
    expect(s.d.settle).not.toHaveBeenCalled();
    expect(s.d.save).not.toHaveBeenCalled();
  });

  it("settles a call that was turned away or cut at what it can have used", async () => {
    for (const [output_tokens, stopReason] of [[0, "turned_away"], [1500, "cut"]] as const) {
      const used = { input_tokens: 0, output_tokens };
      const s = setup([Object.assign(new Error("overloaded"), { status: 529 })], { spent: () => used });
      await runTurn([], 0, turn, s.d);
      expect(s.d.settle).toHaveBeenCalledExactlyOnceWith("u1", { usage: used, tools: [], latencyMs: expect.any(Number), stopReason });
      expect(stopOf(s.events)).toMatchObject({ reason: "busy" });
    }
  });

  it("settles an answer the person stopped, and says nothing more", async () => {
    const stopped = new AbortController();
    const s = setup([], { signal: stopped.signal, spent: () => ({ input_tokens: 10, output_tokens: 1500 }), call: async () => { stopped.abort(); throw new Error("aborted"); } });
    await runTurn([], 0, turn, s.d);
    expect(s.d.settle).toHaveBeenCalledOnce();
    expect(s.events).toEqual([]);
  });

  it("stops when the conversation moved on in another tab", async () => {
    const s = setup([answer("tool_use", [use("a")])], { save: async () => ({ error: "out_of_order" }) });
    await runTurn([], 0, turn, s.d);
    expect(s.d.call).toHaveBeenCalledOnce();
    expect(stopOf(s.events)).toMatchObject({ reason: "changed" });
  });

  it("gives up after its number of calls", async () => {
    const s = setup(Array.from({ length: MAX_CALLS + 2 }, (_, i) => answer("tool_use", [use(`t${i}`)])));
    await runTurn([], 0, turn, s.d);
    expect(s.d.call).toHaveBeenCalledTimes(MAX_CALLS);
    expect(stopOf(s.events)).toMatchObject({ reason: "too_many_steps" });
  });

  it("makes no call once the person has left", async () => {
    const s = setup([], { signal: AbortSignal.abort() });
    await runTurn([], 0, turn, s.d);
    expect(s.d.hold).not.toHaveBeenCalled();
    expect(s.events).toEqual([]);
  });

  it("has an English text for every reason", () => {
    for (const m of Object.values(STOPPED)) expect(ASSISTANT[m], m).toBeTruthy();
  });

  it.each([[401, "", "off"], [400, "Your credit balance is too low", "off"], [429, "", "busy"], [529, "", "busy"], [500, "", "failed"], [400, "prompt is too long: 1", "conversation_full"], [undefined, "Connection error.", "failed"]] as const)(
    "reads provider error %s %s as %s", (status, message, stop) => {
      expect(stopFor(Object.assign(new Error(message), { status }))).toBe(stop);
    });
});

describe("the weight held against the caps", () => {
  it("counts a found tool's schema, and accents as the bytes they are", () => {
    const m = (content: unknown) => [{ role: "assistant", content }] as Anthropic.MessageParam[];
    const plain = promptTokens(1000, m("x"), () => 0);
    expect(plain).toBeGreaterThan(500);
    const block = [{ type: "tool_search_tool_result", content: { tool_references: [{ type: "tool_reference", tool_name: "orders_move" }] } }];
    expect(promptTokens(0, m(block), () => 800) - promptTokens(0, m(block), () => 0)).toBe(400);
    expect(promptTokens(0, m("éé"), () => 0)).toBeGreaterThan(promptTokens(0, m("ee"), () => 0));
  });
});

import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { callCost, maxCost } from "@/lib/ai/cost";
import { type CutCall, usageOfCut } from "./cut";
import { MAX_TOKENS } from "./loop";

const started = { input_tokens: 100, output_tokens: 1, cache_read_input_tokens: 5000, cache_creation_input_tokens: 40, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 40 } } as Anthropic.Usage;
const cut = (content: unknown[] = [], over: Partial<CutCall> = {}) =>
  usageOfCut({ tries: [200], message: { usage: started, content: content as Anthropic.ContentBlock[] }, latencyMs: 0, ...over });

describe("a call that never finished (CON-432)", () => {
  it.each([400, 401, 402, 403, 404, 413, 429, 529])("costs nothing when it was turned away with %s", (status) => {
    const u = usageOfCut({ tries: [status, status], latencyMs: 900 });
    expect(callCost("claude-opus-5-6", u!)).toBe(0);
  });

  it.each([
    ["no try was made", []], ["no answer came", [null]], ["the API broke while working", [500]], ["it timed out there", [504]],
    ["the stream had opened but said nothing", [200]], ["an earlier try got no answer", [null, 429]], ["an earlier try broke", [500, 529]],
  ])("keeps the full hold when %s", (_why, tries) => {
    expect(usageOfCut({ tries, latencyMs: 900 })).toBeNull();
  });

  it("keeps the input and the cache as message_start gave them", () => {
    expect(cut()).toMatchObject({ input_tokens: 100, cache_read_input_tokens: 5000, cache_creation_input_tokens: 40, cache_creation: started.cache_creation });
  });

  it("guesses the output high: time for the thinking nobody sees, the words received, and what was on its way", () => {
    expect(cut()!.output_tokens).toBe(1000);
    expect(cut([{ type: "thinking", thinking: "", signature: "" }], { latencyMs: 5000 })!.output_tokens).toBe(2000);
    expect(cut([{ type: "text", text: "é".repeat(100) }], { latencyMs: 5000 })!.output_tokens).toBe(2100);
    expect(cut([{ type: "tool_use", id: "a", name: "list", input: { kind: "order" } }])!.output_tokens).toBe(1000 + 8);
    // the real count, when it did come, is never lowered
    expect(cut([], { message: { usage: { ...started, output_tokens: 3000 }, content: [] } })!.output_tokens).toBe(3000);
  });

  it("never goes over what the call was allowed to write, so never over its hold", () => {
    const u = cut([{ type: "text", text: "x".repeat(50_000) }], { latencyMs: 300_000 })!;
    expect(u.output_tokens).toBe(MAX_TOKENS);
    expect(callCost("claude-opus-5-6", { ...u, cache_creation: null })!).toBeLessThanOrEqual(maxCost("claude-opus-5-6", 5140, MAX_TOKENS)!);
  });

  it("keeps the full hold when a server tool ran, when the usage is missing, or when an earlier try is unknown", () => {
    expect(cut([{ type: "server_tool_use", id: "s", name: "tool_search_tool_bm25", input: {} }])).toBeNull();
    expect(cut([], { message: { content: [] } })).toBeNull();
    expect(cut([], { tries: [null, 200] })).toBeNull();
    expect(cut([], { tries: [529, 200] })).not.toBeNull();
  });
});

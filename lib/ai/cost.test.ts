import { describe, expect, it } from "vitest";
import { callCost, maxCost, PRICED_MODELS } from "./cost";

const M = 1_000_000;
const none = { input_tokens: 0, output_tokens: 0 };

describe("callCost (CON-333)", () => {
  // microusd for a million tokens of each kind: input, cache read, 5-minute write, 1-hour write, output
  it.each([
    ["claude-opus-5-6", 4, 0.2, 5, 8, 20],
    ["claude-opus-5-5", 4, 0.2, 5, 8, 20],
    ["claude-sonnet-5-6", 2, 0.1, 2.5, 4, 10],
    ["claude-sonnet-5-5", 2, 0.1, 2.5, 4, 10],
    // a million tokens is past Haiku's 100K step, so these are its long-prompt prices
    ["claude-haiku-5-5", 0.5, 0.05, 0.625, 1, undefined],
  ])("%s: each kind of token at its own price", (model, input, read, w5, w1h, output) => {
    expect(callCost(model, { ...none, input_tokens: M })).toBe(input * M);
    expect(callCost(model, { ...none, cache_read_input_tokens: M })).toBe(read * M);
    expect(callCost(model, { ...none, cache_creation_input_tokens: M })).toBe(w5 * M);
    expect(callCost(model, {
      ...none, cache_creation_input_tokens: M, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: M },
    })).toBe(w1h * M);
    if (output) expect(callCost(model, { ...none, output_tokens: M })).toBe(output * M);
  });

  it("has a case above for every model it prices", () => {
    expect(PRICED_MODELS).toHaveLength(5);
  });

  it("adds up a real call", () => {
    // 1,000 x $4 + 10,000 x $0.20 + 2,000 x $5 + 500 x $20, per million
    expect(callCost("claude-opus-5-6", {
      input_tokens: 1000, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 2000, output_tokens: 500,
    })).toBe(4000 + 2000 + 10_000 + 10_000);
  });

  it("moves Haiku to the long price past 100,000 prompt tokens, cached ones counted, output included", () => {
    const at = { input_tokens: 40_000, cache_read_input_tokens: 60_000, output_tokens: 1000 };
    expect(callCost("claude-haiku-5-5", at)).toBe(4000 + 600 + 500);
    expect(callCost("claude-haiku-5-5", { ...at, input_tokens: 40_002 })).toBe(20_001 + 3000 + 2500);
  });

  it("rounds up, reads null as 0, and has no price for an unknown model", () => {
    expect(callCost("claude-haiku-5-5", { ...none, cache_read_input_tokens: 1 })).toBe(1);
    expect(callCost("claude-opus-5-6", { input_tokens: null, output_tokens: 1, cache_read_input_tokens: null, cache_creation: null })).toBe(20);
    expect(callCost("claude-unknown", none)).toBeNull();
    expect(callCost("constructor", none)).toBeNull();
  });

  it("maxCost is never under what the call then costs", () => {
    const max = maxCost("claude-opus-5-6", 20_000, 4000)!;
    expect(max).toBe(100_000 + 80_000);
    expect(callCost("claude-opus-5-6", { input_tokens: 20_000, output_tokens: 4000 })).toBeLessThanOrEqual(max);
    expect(maxCost("claude-unknown", 1, 1)).toBeNull();
  });
});

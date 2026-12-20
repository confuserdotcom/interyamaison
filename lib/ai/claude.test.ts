import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { advisorOn } = await import("./claude");

describe("advisorOn (CON-326)", () => {
  it("is off without a key, so the shop shows no advisor button", () => {
    expect(advisorOn({})).toBe(false);
    expect(advisorOn({ ANTHROPIC_API_KEY: "" })).toBe(false);
    expect(advisorOn({ ANTHROPIC_API_KEY: "   " })).toBe(false);
  });

  it("is off with only another provider's key: the advisor runs on Claude alone", () => {
    expect(advisorOn({ GEMINI_API_KEY: "g", OPENAI_API_KEY: "o" })).toBe(false);
  });

  it("is on once an Anthropic key is set", () => {
    expect(advisorOn({ ANTHROPIC_API_KEY: "k" })).toBe(true);
  });
});

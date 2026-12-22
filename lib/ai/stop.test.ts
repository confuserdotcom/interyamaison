import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const parse = vi.fn(), create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error { status?: number; }
  return { default: class { static APIError = APIError; messages = { parse }; beta = { messages: { create } }; } };
});
vi.mock("@/lib/ai/limit", () => ({ allow: () => true, allowShared: async () => true, clientIp: () => "test" }));
vi.mock("@/lib/businessFacts", () => ({ getBusiness: async () => ({ street: "", city: "Oujda", hours: { en: [], fr: [] } }) }));
vi.mock("@/lib/shop/data", () => ({
  getProducts: async () => [],
  getPromotions: async () => [],
  getShopSettings: async () => ({ zones: [], fragileExtra: 0, large: { over: 100, pct: 0, overMore: 200, pctMore: 0 }, payments: {}, depositPct: 0.5, promise: { guaranteeYears: 2, callbackHours: 24 }, rates: {} }),
}));

import { POST } from "@/app/api/assistant/route";
import { anthropicText } from "./providers/anthropic";
import { AIError } from "./types";

const ask = () => POST(new Request("http://localhost/api/assistant", { method: "POST", body: JSON.stringify({ lang: "fr", messages: [{ role: "user", content: "Bonjour" }] }) }));
const failed = { stop_reason: "schema_enforcement_failed", content: [{ type: "text", text: "Je cherche" }, { type: "tool_use", id: "t1", name: "search_catalogue", input: {} }] };

beforeEach(() => { parse.mockReset(); create.mockReset(); vi.stubEnv("ANTHROPIC_API_KEY", "test"); });

describe("an answer that does not match its schema (CON-414)", () => {
  it("the advisor drops it, asks again and shows only the good answer", async () => {
    create.mockResolvedValueOnce(failed).mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Bonjour !" }] });
    const r = await ask();
    expect(await r.json()).toEqual({ text: "Bonjour !", cards: [] });
    expect(create).toHaveBeenCalledTimes(2);
    // the failed turn is not kept in the conversation
    expect(create.mock.calls[1][0].messages).toEqual([{ role: "user", content: "Bonjour" }]);
  });
  it("the advisor gives up after its turn limit instead of showing a fragment", async () => {
    create.mockResolvedValue(failed);
    const r = await ask();
    expect(r.status).toBe(502);
    expect(create).toHaveBeenCalledTimes(5);
  });
  it("the text adapter reports a failure worth trying again, even when the fragment parses", async () => {
    parse.mockResolvedValue({ stop_reason: "schema_enforcement_failed", parsed_output: { ok: true } });
    const e = await anthropicText().json({ name: "x", prompt: "x", schema: z.object({ ok: z.boolean() }) }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(AIError);
    expect((e as AIError).retry).toBe(true);
  });
});

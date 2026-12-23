import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, from, bucket, staff, aal } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), bucket: vi.fn(), staff: vi.fn(), aal: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ supabaseService: () => ({ rpc, from, storage: { from: bucket } }) }));
vi.mock("@/lib/auth/session", () => ({ getStaff: staff, getAssurance: aal }));

import { appendMessages, holdCall, photoLinks, settleCall, startConversation, storePhoto } from "./assistant";

const call = { conversation: "c1", model: "claude-opus-5-6", promptTokens: 1000, maxTokens: 1000 };
const start = { title: "  Retards  ", model: "claude-opus-5-6", promptVersion: "1", promptTokens: 1000, maxTokens: 1000 };
/** the owner's caps, as the settings row answers; null when it cannot be read */
const capsAre = (person: number | null, company = 500) => from.mockReturnValue({ select: () => ({ eq: () => ({ single: async () =>
  person === null ? { data: null, error: { message: "no row" } } : { data: { person_day_cents: person, company_day_cents: company }, error: null } }) }) });
const usage = { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 1000, cache_creation_input_tokens: null };

describe("the assistant's storage and caps (CON-333)", () => {
  beforeEach(() => {
    rpc.mockReset(); from.mockReset();
    capsAre(200);
    staff.mockResolvedValue({ id: "p1", role: "owner" });
    aal.mockResolvedValue({ current: "aal2", next: "aal2" });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it.each([
    ["signed out", null, "aal1"],
    ["an owner without the second step", { id: "p1", role: "owner" }, "aal1"],
  ])("does nothing for %s", async (_who, person, current) => {
    staff.mockResolvedValue(person);
    aal.mockResolvedValue({ current, next: "aal2" });
    expect(await startConversation(start)).toMatchObject({ ok: false, refused: "unavailable" });
    expect(await appendMessages("c1", 0, [{ role: "user", content: "x" }])).toEqual({ error: "refused" });
    expect(await holdCall(call)).toMatchObject({ ok: false, refused: "unavailable" });
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("holds the most the call can cost, for the person of the session, under the day's caps", async () => {
    capsAre(150);
    rpc.mockResolvedValue({ data: { id: "u1" }, error: null });
    expect(await holdCall(call)).toEqual({ ok: true, id: "u1" });
    expect(rpc).toHaveBeenCalledWith("assistant_hold", {
      p_person: "p1", p_conversation: "c1", p_model: "claude-opus-5-6", p_max_cost: 25_000,
      p_person_cap: 1_500_000, p_company_cap: 5_000_000,
    });
  });

  it("says which cap is reached", async () => {
    rpc.mockResolvedValueOnce({ data: { refused: "person" }, error: null }).mockResolvedValueOnce({ data: { refused: "company" }, error: null });
    expect(await holdCall(call)).toMatchObject({ ok: false, refused: "person", message: expect.stringContaining("votre budget") });
    expect(await holdCall(call)).toMatchObject({ ok: false, refused: "company", message: expect.stringContaining("L'atelier") });
  });

  it("starts a conversation only under the day's caps, for the person of the session", async () => {
    rpc.mockResolvedValueOnce({ data: { id: "c9" }, error: null }).mockResolvedValueOnce({ data: { refused: "person" }, error: null });
    expect(await startConversation(start)).toEqual({ ok: true, id: "c9" });
    expect(rpc).toHaveBeenCalledWith("assistant_start", {
      p_person: "p1", p_title: "Retards", p_model: "claude-opus-5-6", p_prompt_version: "1", p_max_cost: 25_000,
      p_person_cap: 2_000_000, p_company_cap: 5_000_000,
    });
    expect(await startConversation(start)).toMatchObject({ ok: false, refused: "person", message: expect.stringContaining("votre budget") });
  });

  it("starts nothing when the check fails", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "timeout" } });
    expect(await startConversation(start)).toMatchObject({ ok: false, refused: "unavailable" });
    capsAre(null);
    expect(await startConversation(start)).toMatchObject({ ok: false, refused: "unavailable" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("refuses, and logs, when the check fails or the model has no price", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "timeout" } }).mockRejectedValueOnce(new Error("network"));
    expect(await holdCall(call)).toMatchObject({ ok: false, refused: "unavailable" });
    expect(await holdCall(call)).toMatchObject({ ok: false, refused: "unavailable" });
    expect(await holdCall({ ...call, model: "claude-unknown" })).toMatchObject({ ok: false, refused: "unavailable" });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalledTimes(3);
  });

  it("settles with the real cost, and never throws", async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null }).mockRejectedValueOnce(new Error("network"));
    const c = { model: "claude-opus-5-6", usage, tools: ["find"], latencyMs: 812.4, stopReason: "end_turn" };
    await settleCall("u1", c);
    expect(rpc).toHaveBeenCalledWith("assistant_settle", {
      p_id: "u1", p_cost: 400 + 200 + 200, p_input: 100, p_cache_read: 1000, p_cache_write: 0, p_output: 10,
      p_tools: ["find"], p_latency_ms: 812, p_stop_reason: "end_turn",
    });
    await expect(settleCall("u1", c)).resolves.toBeUndefined();
  });

  it("stores a plain string as a text block, and passes blocks through untouched", async () => {
    rpc.mockResolvedValue({ data: 2, error: null });
    const thinking = [{ type: "thinking" as const, thinking: "", signature: "s" }];
    expect(await appendMessages("c1", 0, [{ role: "user", content: "Bonjour" }, { role: "assistant", content: thinking }])).toEqual({ last: 2 });
    expect(rpc.mock.calls[0][1].p_messages).toEqual([
      { role: "user", content: [{ type: "text", text: "Bonjour" }] }, { role: "assistant", content: thinking },
    ]);
  });

  it("tells a second tab from a failure", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "out_of_order" } }).mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    expect(await appendMessages("c1", 0, [{ role: "user", content: "x" }])).toEqual({ error: "out_of_order" });
    expect(await appendMessages("c1", 0, [{ role: "user", content: "x" }])).toEqual({ error: "failed" });
  });

  it("refuses, and holds nothing, when the owner's caps cannot be read", async () => {
    capsAre(null);
    expect(await holdCall(call)).toMatchObject({ ok: false, refused: "unavailable" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("photos in a conversation (CON-335)", () => {
  const photo = { body: Buffer.from("x"), width: 1280, height: 853 };
  /** one query that answers `end`, whatever is asked of it */
  const query = (end: unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "insert"]) q[m] = vi.fn(() => q);
    q.maybeSingle = q.single = vi.fn(async () => end);
    return q;
  };
  const files = { upload: vi.fn(), remove: vi.fn(async () => ({})), createSignedUrl: vi.fn(async () => ({ data: { signedUrl: "https://signed" } })), createSignedUrls: vi.fn(async () => ({ data: [] })) };

  beforeEach(() => {
    from.mockReset(); bucket.mockReset().mockReturnValue(files);
    files.upload.mockReset().mockResolvedValue({ error: null });
    files.remove.mockClear(); files.createSignedUrls.mockClear();
    staff.mockResolvedValue({ id: "p1", role: "owner" });
    aal.mockResolvedValue({ current: "aal2", next: "aal2" });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("stores nothing for someone signed out, or in a conversation that is not theirs", async () => {
    staff.mockResolvedValueOnce(null);
    expect(await storePhoto("c1", photo)).toBeNull();
    const own = query({ data: null });
    from.mockReturnValue(own);
    expect(await storePhoto("c1", photo)).toBeNull();
    expect(own.eq).toHaveBeenCalledWith("owner_id", "p1");
    expect(files.upload).not.toHaveBeenCalled();
  });

  it("keeps the file in the conversation's own folder, and takes it away again when its row fails", async () => {
    from.mockReturnValueOnce(query({ data: { id: "c1" } })).mockReturnValueOnce(query({ data: { id: "a1" }, error: null }));
    expect(await storePhoto("c1", photo)).toEqual({ id: "a1", url: "https://signed" });
    expect(files.upload.mock.calls[0][0]).toMatch(/^assistant\/c1\/[0-9a-f-]{36}\.webp$/);
    from.mockReturnValueOnce(query({ data: { id: "c1" } })).mockReturnValueOnce(query({ data: null, error: { message: "no" } }));
    expect(await storePhoto("c1", photo)).toBeNull();
    expect(files.remove).toHaveBeenCalledWith([files.upload.mock.calls[1][0]]);
  });

  it("signs only the assistant's own files: the bucket also holds clients' photos", async () => {
    expect((await photoLinks(["2026-12-01/00000000-0000-4000-8000-000000000009.jpg", "assistant/../x.webp"])).size).toBe(0);
    expect(files.createSignedUrls).not.toHaveBeenCalled();
  });
});

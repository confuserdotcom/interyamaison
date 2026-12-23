import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

// The door of the assistant, app/api/admin/assistant/route.ts (CON-342): who gets in, how much they may send,
// and what an error tells. Claude is a stand-in; the real session is tested by scripts/e2e/assistant-api.mjs.

const m = vi.hoisted(() => ({ staff: vi.fn(), aal: vi.fn(), start: vi.fn(), hold: vi.fn(), save: vi.fn(), stream: vi.fn(), ctx: vi.fn(), open: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getStaff: m.staff, getAssurance: m.aal }));
vi.mock("@/lib/admin/commands/ctx", () => ({ commandCtx: m.ctx }));
vi.mock("@/lib/admin/lang-server", () => ({ adminT: async (lang?: string) => Object.assign((s: string) => s, { lang: lang ?? "fr" }) }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/admin/assistant/access", () => ({ assistantOpen: m.open }));
vi.mock("@/lib/ai/claude", () => ({ MODEL: "claude-opus-5-6", claude: () => ({ messages: { stream: m.stream } }) }));
vi.mock("@/lib/server/privileged/assistant", () => ({ REFUSED: { unavailable: "indisponible" }, startConversation: m.start, holdCall: m.hold, settleCall: vi.fn(), appendMessages: m.save }));
vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));
const { POST } = await import("@/app/api/admin/assistant/route");

const URL_ = "https://interya.test/api/admin/assistant";
const post = (body: string, headers: Record<string, string> = {}) =>
  POST(new Request(URL_, { method: "POST", body, headers: { host: "interya.test", origin: "https://interya.test", "content-type": "application/json", ...headers } }));
const ask = (over: object = {}) => JSON.stringify({ text: "Combien de commandes ?", lang: "fr", ...over });
let f: ReturnType<typeof fakeCtx>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  f = fakeCtx({ role: "staff" });
  Object.assign(f.ctx.sb, { auth: { getSession: async () => ({ data: { session: null } }) } });
  m.ctx.mockImplementation(async () => f.ctx);
  m.staff.mockResolvedValue({ id: "p1", name: "Aya", role: "staff" });
  m.aal.mockResolvedValue({ current: "aal1", next: "aal1" });
  m.open.mockReturnValue(true);
  m.start.mockResolvedValue({ ok: true, id: "c1" });
  m.hold.mockResolvedValue({ ok: true, id: "u1" });
  m.save.mockResolvedValue({ last: 3 });
  m.stream.mockReturnValue({ on: () => {}, finalMessage: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Trois." }], usage: { input_tokens: 1, output_tokens: 1 } }) });
});
/** nothing was read as the person, stored or paid for */
const untouched = () => { for (const spy of [m.ctx, m.start, m.hold, m.stream]) expect(spy).not.toHaveBeenCalled(); };

describe("who gets in", () => {
  it("a signed-in person gets an answer", async () => {
    const r = await post(ask());
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('"type":"done"');
  });

  it("signed out: 401; an owner without the code: 403; nothing happens", async () => {
    m.staff.mockResolvedValue(null);
    expect((await post(ask())).status).toBe(401);
    m.staff.mockResolvedValue({ id: "p1", name: "Aya", role: "owner" });
    m.aal.mockResolvedValue({ current: "aal1", next: "aal2" });
    expect((await post(ask())).status).toBe(403);
    untouched();
  });

  it("a person the assistant is not open to: 503, and nothing happens", async () => {
    m.open.mockReturnValue(false);
    expect((await post(ask())).status).toBe(503);
    untouched();
  });

  it.each(["https://evil.test", "https://interya.test.evil.test", "null", "not a url"])("a page of another site (%s) cannot ask in the person's name", async (origin) => {
    const r = await post(ask(), { origin });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ error: "origin" });
    untouched();
  });

  it("behind a proxy, the address the visitor typed counts", async () => {
    expect((await post(ask(), { host: "10.0.0.1:3000", "x-forwarded-host": "interya.test" })).status).toBe(200);
  });
});

describe("how much may be sent", () => {
  it.each([["no text", ask({ text: "  " })], ["4,001 letters", ask({ text: "a".repeat(4001) })], ["not JSON", "{"], ["not an object", "[]"], ["a wrong id", ask({ conversation: "1 or 1=1" })], ["a long page", ask({ page: "/admin/".padEnd(201, "a") })]])(
    "%s: 400", async (_n, body) => { expect((await post(body)).status).toBe(400); untouched(); });

  it("4,000 letters, all accents, still pass", async () => { expect((await post(ask({ text: "é".repeat(4000) }))).status).toBe(200); });

  it("a huge body is refused before it is all read, whoever sends it", async () => {
    m.staff.mockResolvedValue(null);
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({ pull(c) { pulled++; if (pulled > 200) c.close(); else c.enqueue(new Uint8Array(16_384).fill(32)); } });
    const r = await POST(new Request(URL_, { method: "POST", body, headers: { host: "interya.test" }, duplex: "half" } as RequestInit));
    expect(r.status).toBe(413);
    expect(pulled).toBeLessThan(20);
    untouched();
  });
});

describe("over the day's budget", () => {
  it.each(["person", "company"])("%s: refused before a conversation exists, with the reason", async (refused) => {
    m.start.mockResolvedValue({ ok: false, refused, message: "budget du jour" });
    const r = await post(ask());
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: `cap_${refused}`, message: "budget du jour" });
    expect(m.hold).not.toHaveBeenCalled();
    expect(m.stream).not.toHaveBeenCalled();
  });

  it("the start is asked with the weight of the first call itself", async () => {
    await (await post(ask())).text();
    const { promptTokens, maxTokens } = m.start.mock.calls[0][0];
    expect(m.hold.mock.calls[0][0]).toMatchObject({ promptTokens, maxTokens });
  });

  it("a check that cannot answer refuses too", async () => {
    m.start.mockResolvedValue({ ok: false, refused: "unavailable", message: "indisponible" });
    expect((await post(ask())).status).toBe(503);
    expect(m.stream).not.toHaveBeenCalled();
  });
});

describe("what an error tells", () => {
  const SECRET = "Salma Benali 0612345678 sk-ant-x";
  it("a provider error is a plain sentence for the person", async () => {
    m.stream.mockReturnValue({ on: () => {}, finalMessage: async () => { throw Object.assign(new Error(`500 ${SECRET}`), { status: 500 }); } });
    const out = await (await post(ask())).text();
    expect(out).toContain('"reason":"failed"');
    expect(out).not.toContain("Salma");
  });

  it("so is anything else that breaks", async () => {
    m.hold.mockRejectedValue(new Error(SECRET));
    const out = await (await post(ask())).text();
    expect(out).toContain('"type":"stop"');
    expect(out).not.toContain("Salma");
  });

  it("the words of a question and of a client never reach the logs", async () => {
    f = fakeCtx({ role: "staff", answers: [{ error: { message: "boom", details: "Failing row contains (Salma)" } }] });
    Object.assign(f.ctx.sb, { auth: { getSession: async () => ({ data: { session: null } }) } });
    const use = { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t", name: "list", input: { kind: "client", search: "Salma Benali" } }], usage: { input_tokens: 1, output_tokens: 1 } };
    m.stream.mockReturnValueOnce({ on: () => {}, finalMessage: async () => use });
    await (await post(ask({ text: "Où est Salma Benali ?" }))).text();
    expect(console.error).toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("Salma");
  });

  it("someone else's conversation is not found, and costs nothing", async () => {
    f = fakeCtx({ role: "staff", answers: [{ data: [] }, { data: null }] });
    Object.assign(f.ctx.sb, { auth: { getSession: async () => ({ data: { session: null } }) } });
    expect((await post(ask({ conversation: "00000000-0000-4000-8000-000000000009" }))).status).toBe(404);
    expect(m.hold).not.toHaveBeenCalled();
  });
});

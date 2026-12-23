import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx, methods } from "@/tests/commands/fakeCtx";
import { MAX_CHARS } from "./text";

vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));
vi.mock("@/lib/shop/data", async (orig) => ({ ...(await orig<object>()), getProducts: async () => [], getShopSettings: async () => ({ rates: {} }), getPromotions: async () => [] }));
const { COMMANDS } = await import("@/lib/admin/commands/registry");
const { CORE, TOOLS, commandOf, runTool, toolName } = await import("./tools");
const { KINDS, RECORDS } = await import("./records");
type RecordKind = import("./records").RecordKind;

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });

/** a row whose every field is as long as a person could make it */
const LONG = "Événement très long | ".repeat(60);
const row = (over: Record<string, unknown> = {}): unknown => new Proxy(over, {
  get: (t, k) => {
    if (typeof k !== "string" || k === "then" || k === "toJSON") return undefined;
    if (k in t) return t[k];
    if (/_c$|qty|stars|minutes|on_hand|reserved|available|position|lead_days/.test(k)) return 123_456_789;
    if (/_at$|_on$|_until$|^at$/.test(k)) return k.endsWith("_on") ? "2026-12-31" : "2026-12-31T23:00:00Z";
    if (/^(clients|orders|suppliers|materials)$/.test(k)) return row();
    if (k === "id") return "00000000-0000-4000-8000-000000000009";
    if (/number|ref$/.test(k)) return "C-2026-000123";
    if (k === "lines") return Array.from({ length: 40 }, () => row());
    return LONG;
  },
});

describe("the tools given to the model (CON-334)", () => {
  it("offers every command but the one that calls an AI itself, each under a name the API accepts", () => {
    const names = TOOLS.flatMap((t) => ("name" in t ? [t.name] : []));
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
    const missing = COMMANDS.filter((c) => !names.includes(toolName(c))).map((c) => c.name);
    expect(missing).toEqual(["requests.draft_reply"]);
  });

  it("loads only the search and the core tools; the rest is found on demand", () => {
    const loaded = TOOLS.filter((t) => !("defer_loading" in t && t.defer_loading)).flatMap((t) => ("name" in t ? [t.name] : []));
    expect(loaded).toEqual(["tool_search_tool_bm25", "find", "get", "list", "today", "undo_lookup", "preview", "explain_refusal"]);
    // the API refuses a cache mark on a deferred tool; ours is on the system text
    expect(JSON.stringify(TOOLS)).not.toContain("cache_control");
  });

  it("runs no command that writes, for anyone, and touches nothing", async () => {
    for (const c of COMMANDS.filter((x) => x.rung !== "read")) {
      const f = fakeCtx();
      const a = await runTool(toolName(c), {}, f.ctx);
      expect(a.error, c.name).toBe(true);
      expect(a.text).toContain("can only read");
      expect(a.refused, c.name).toMatchObject({ why: "reads_only", what: c.label.fr });
      expect(f.queries, c.name).toEqual([]);
    }
  });

  it("every core tool only reads", () => { for (const c of CORE) expect(c.rung, c.name).toBe("read"); });

  it("answers an unknown tool, and a wrong input, in words", async () => {
    expect((await runTool("nope", {}, fakeCtx().ctx)).error).toBe(true);
    expect((await runTool("list", { kind: "salary" }, fakeCtx().ctx)).text).toContain("kind");
    expect(commandOf("list")).toBeTruthy();
  });
});

describe("what a tool answers", () => {
  it.each(KINDS)("%s: a full list and a full record stay in the budget, without contact details", async (kind) => {
    const k: RecordKind = RECORDS[kind];
    for (const word of ["phone", "email", "address"]) expect(k.cols).not.toContain(word);
    const l = fakeCtx({ answers: [{ data: Array.from({ length: 20 }, () => row()) }] });
    const list = await runTool("list", { kind }, l.ctx);
    expect(list.error, list.text).toBe(false);
    expect(list.text.length).toBeLessThanOrEqual(MAX_CHARS);
    const many = { data: Array.from({ length: 15 }, () => row()) };
    const g = fakeCtx({ answers: [{ data: [row()] }, many, many, many] });
    const ref = k.key === "id" ? "00000000-0000-4000-8000-000000000009" : "C-2026-000123";
    const get = await runTool("get", { kind, ref }, g.ctx);
    expect(get.error, get.text).toBe(false);
    expect(get.text.length).toBeLessThanOrEqual(MAX_CHARS);
    expect(get.card).toMatchObject({ type: "record", kind });
  });

  it("refuses by role before any query", async () => {
    const f = fakeCtx({ role: "artisan" });
    const a = await runTool("list", { kind: "invoice" }, f.ctx);
    expect(a).toMatchObject({ error: true });
    expect(a.text).toContain("role");
    expect(f.queries).toEqual([]);
  });

  it("reads nothing for an owner without the second step where it is needed", async () => {
    const f = fakeCtx({ aal2: false });
    expect((await runTool("list", { kind: "invoice" }, f.ctx)).error).toBe(true);
    expect(f.queries).toEqual([]);
  });

  it("filters by days in Oujda, late and words", async () => {
    const f = fakeCtx({ answers: [{ data: [] }] });
    await runTool("list", { kind: "order", late: true, search: 'a%"b', from: "2026-12-01", to: "2026-12-31" }, f.ctx);
    const calls = f.queries[0].calls;
    expect(methods(f.queries[0])).toEqual(expect.arrayContaining(["in", "lt", "gte", "or", "range"]));
    expect(calls.find(([m]) => m === "or")![1][0]).toBe('number.ilike."%a  b%",client_name.ilike."%a  b%"');
    const to = calls.filter(([m, a]) => m === "lt" && a[0] === "created_at")[0][1][1] as string;
    expect(to > "2026-12-31T20" && to <= "2027-01-01T00:00:00.000Z").toBe(true);
  });

  it.each([[{ kind: "order", status: "nope" }, "It has: confirmed"], [{ kind: "client", late: true }, "late does not apply"], [{ kind: "material", from: "2026-12-01" }, "no created date"], [{ kind: "order", from: "2026-02-31" }, "real days"]])(
    "explains a filter that cannot work: %j", async (input, words) => {
      const f = fakeCtx();
      const a = await runTool("list", input, f.ctx);
      expect(a.error).toBe(true);
      expect(a.text).toContain(words);
    });

  it("tells a failed read from an empty one", async () => {
    expect((await runTool("list", { kind: "order" }, fakeCtx({ answers: [{ error: { message: "boom" } }] }).ctx)).text).toContain("did not answer");
    expect((await runTool("get", { kind: "order", ref: "x" }, fakeCtx({ answers: [{ data: [] }] }).ctx)).text).toContain("No order with this ref");
  });

  it("history gives old and new values, but no phone number", async () => {
    const f = fakeCtx({ role: "owner", answers: [{ data: [{ id: "00000000-0000-4000-8000-000000000009", number: "C-2026-0001" }] },
      { data: [{ at: "2026-12-20T10:00:00Z", actor: null, via: "assistant", action: "update", before: { due_on: "2026-12-20", phone: "0612345678", version: 1 }, after: { due_on: "2026-12-24", phone: "0699999999", version: 2 } }] }, { data: [] }] });
    const a = await runTool("undo_lookup", { kind: "order", ref: "C-2026-0001" }, f.ctx);
    expect(a.text).toContain("due_on: 2026-12-20 to 2026-12-24");
    expect(a.text).toContain("phone changed");
    expect(a.text).not.toMatch(/06\d{8}/);
  });

  it("explains a refusal with the roles that may", async () => {
    const c = COMMANDS.find((x) => x.name === "catalogue.set_online") ?? COMMANDS.find((x) => x.rung !== "read")!;
    const a = await runTool("explain_refusal", { command: toolName(c) }, fakeCtx({ role: "artisan" }).ctx);
    expect(a.error).toBe(false);
    expect(a.text).toContain("Open to:");
  });
});

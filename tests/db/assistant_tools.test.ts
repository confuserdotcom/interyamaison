// The assistant's reading tools on the real schema (CON-334): every column, view and filter they name
// exists, and row-level security decides what each person gets. The unit tests cover the wording.
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type { Ctx } from "@/lib/admin/commands/types";
import type { Role } from "@/lib/admin/permissions/matrix";
import { type TestUser, makeUser, service, signedIn } from "./clients";

vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));
vi.mock("@/lib/shop/data", () => ({ getProducts: async () => [], getShopSettings: async () => ({ rates: {} }), getPromotions: async () => [] }));
vi.mock("@/lib/businessFacts", async (orig) => ({ ...(await orig<object>()), getBusiness: async () => ({ name: "Interya", address: null, city: "Oujda" }) }));
const { runTool } = await import("@/lib/admin/assistant/tools");
const { KINDS, RECORDS } = await import("@/lib/admin/assistant/records");
type RecordKind = import("@/lib/admin/assistant/records").RecordKind;

const s = service();
const NAME = `Zoulikha ${Date.now()}`;
let owner: Ctx, staff: Ctx, artisan: Ctx;
let client = "";

const ctxOf = async (u: TestUser, role: Role): Promise<Ctx> => ({
  staff: { id: u.id, role }, aal: u.totp ? { current: "aal2", next: "aal2" } : { current: "aal1", next: "aal1" },
  sb: (await signedIn(u)) as unknown as Ctx["sb"], refresh: { tag: () => {}, path: () => {} }, after: () => {},
});

beforeAll(async () => {
  const [o, st, a] = await Promise.all([makeUser("owner", "Outils Owner"), makeUser("staff", "Outils Staff"), makeUser("artisan", "Outils Artisan")]);
  [owner, staff, artisan] = await Promise.all([ctxOf(o, "owner"), ctxOf(st, "staff"), ctxOf(a, "artisan")]);
  const { data, error } = await s.from("clients").insert({ name: NAME, phone: `+2126${String(Date.now()).slice(-8)}`, city: "Oujda" }).select("id").single();
  if (error) throw error;
  client = data.id;
});
afterAll(async () => { if (client) await s.from("clients").delete().eq("id", client); });

describe("every kind of record", () => {
  test.each(KINDS)("%s: lists, filters, searches and opens", async (kind) => {
    const k: RecordKind = RECORDS[kind];
    const inputs: Record<string, unknown>[] = [{}, { search: "zz' ),(x" }, { cursor: 90_000 }];
    if (k.status) inputs.push(...Object.keys(k.status.labels).map((status) => ({ status })));
    if (k.created) inputs.push({ from: "2026-01-01", to: "2026-12-31" });
    if (k.due) inputs.push({ date: "due", from: "2026-01-01", to: "2026-12-31" });
    if (k.late) inputs.push({ late: true });
    const answers = await Promise.all(inputs.map((i) => runTool("list", { kind, ...i }, owner)));
    answers.forEach((a, n) => expect(a.error, `${JSON.stringify(inputs[n])}: ${a.text}`).toBe(false));
    const card = answers[0].card;
    const first = card?.type === "list" ? card.rows[0] : undefined;
    if (first) {
      const one = await runTool("get", { kind, ref: first.ref }, owner);
      expect(one.error, one.text).toBe(false);
      const past = await runTool("undo_lookup", { kind, ref: first.ref }, owner);
      expect(past.error, past.text).toBe(false);
    }
  });
});

describe("as the person", () => {
  test("a client is found and read without their phone number", async () => {
    const found = await runTool("find", { query: NAME }, staff);
    expect(found.text).toContain(client);
    const one = await runTool("get", { kind: "client", ref: client }, staff);
    expect(one.text).toContain(NAME);
    for (const t of [found.text, one.text, JSON.stringify([found.card, one.card])]) expect(t).not.toMatch(/\+?2126\d{8}|06\d{8}/);
  });

  test("an artisan is refused the clients, and search does not show them either", async () => {
    expect((await runTool("get", { kind: "client", ref: client }, artisan)).error).toBe(true);
    expect((await runTool("find", { query: NAME }, artisan)).text).not.toContain(client);
  });

  test("today answers for each role", async () => {
    for (const c of [owner, staff, artisan]) { const a = await runTool("today", {}, c); expect(a.error, a.text).toBe(false); }
  });

  test("the history is for those who may open it", async () => {
    expect((await runTool("undo_lookup", { kind: "client", ref: client }, owner)).text).toContain("created");
    expect((await runTool("undo_lookup", { kind: "client", ref: client }, artisan)).error).toBe(true);
  });
});

test("a stored tool call comes back with its keys in the order the model wrote them", async () => {
  const me = owner.staff!.id;
  const { data: c } = await s.from("assistant_conversations").insert({ owner_id: me, title: "Ordre", model: "claude-opus-5-6", prompt_version: "1" }).select("id").single();
  const content = [{ type: "tool_use", id: "t1", name: "list", input: { status: "ready", kind: "order", a: 1 } }];
  const { error } = await s.rpc("assistant_append", { p_person: me, p_conversation: c!.id, p_after: 0, p_messages: [{ role: "assistant", content }] });
  expect(error).toBeNull();
  const { data } = await owner.sb.from("assistant_messages").select("content").eq("conversation_id", c!.id).single();
  expect(JSON.stringify(data!.content)).toBe(JSON.stringify(content));
});

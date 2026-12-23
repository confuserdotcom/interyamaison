// The admin assistant's storage and its caps (CON-333, ADR 0030): a conversation is private to its
// owner, its messages are only ever added, and only the server writes them and the bill.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let owner: TestUser, staff: TestUser, other: TestUser;
let ow: SupabaseClient, st: SupabaseClient, ot: SupabaseClient;
const s = service();
const BIG = 1_000_000_000_000;
const TABLES = ["assistant_conversations", "assistant_messages", "assistant_attachments", "assistant_usage"] as const;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const talk = async (u: TestUser) =>
  ok(await s.from("assistant_conversations").insert({ owner_id: u.id, title: "Test", model: "claude-opus-5-6", prompt_version: "1" }).select("id").single()).id as string;
const msg = (text: string, role = "user") => ({ role, content: [{ type: "text", text }] });
const append = (u: TestUser, c: string, after: number, messages: unknown) =>
  s.rpc("assistant_append", { p_person: u.id, p_conversation: c, p_after: after, p_messages: messages });
const hold = (u: TestUser, c: string, cost: number, person = BIG, company = BIG) =>
  s.rpc("assistant_hold", { p_person: u.id, p_conversation: c, p_model: "claude-opus-5-6", p_max_cost: cost, p_person_cap: person, p_company_cap: company });
const start = (u: TestUser, cost: number, person = BIG, company = BIG) =>
  s.rpc("assistant_start", { p_person: u.id, p_title: "Test", p_model: "claude-opus-5-6", p_prompt_version: "1", p_max_cost: cost, p_person_cap: person, p_company_cap: company });
const settle = (id: string, cost: number) =>
  s.rpc("assistant_settle", { p_id: id, p_cost: cost, p_input: 10, p_cache_read: 20, p_cache_write: 30, p_output: 40, p_tools: ["find"], p_latency_ms: 900, p_stop_reason: "end_turn" });
const photo = (c: string) => ({ conversation_id: c, path: `assistant/${c}/${crypto.randomUUID()}.webp`, width: 800, height: 600 });

beforeAll(async () => {
  [owner, staff, other] = await Promise.all([makeUser("owner", "Propriétaire Assistant"), makeUser("staff", "Staff Assistant"), makeUser("staff", "Autre Assistant")]);
  [ow, st, ot] = await Promise.all([signedIn(owner), signedIn(staff), signedIn(other)]);
});

describe("a conversation is private", () => {
  test("its owner reads it; a colleague, the atelier's owner and a visitor do not", async () => {
    const c = await talk(staff);
    ok(await append(staff, c, 0, [msg("Bonjour")]));
    ok(await s.from("assistant_attachments").insert(photo(c)).select("id"));
    for (const [table, col] of [["assistant_conversations", "id"], ["assistant_messages", "conversation_id"], ["assistant_attachments", "conversation_id"]]) {
      expect(ok(await st.from(table).select("*").eq(col, c)), table).toHaveLength(1);
      expect(ok(await ot.from(table).select("*").eq(col, c)), table).toHaveLength(0);
      expect(ok(await ow.from(table).select("*").eq(col, c)), table).toHaveLength(0);
      expect((await anon().from(table).select("*").eq(col, c)).error?.code, table).toBe("42501");
    }
  });

  test("the owner's password without the second step opens nothing; a person switched off neither", async () => {
    const c = await talk(owner);
    ok(await append(owner, c, 0, [msg("Marges ?")]));
    const half = await signedIn(owner, { secondStep: false });
    expect(ok(await half.from("assistant_conversations").select("id"))).toHaveLength(0);
    expect(ok(await half.from("assistant_messages").select("id"))).toHaveLength(0);
    expect(ok(await ow.from("assistant_messages").select("id").eq("conversation_id", c))).toHaveLength(1);

    const gone = await makeUser("staff", "Parti Assistant");
    const g = await signedIn(gone), d = await talk(gone);
    expect(ok(await g.from("assistant_conversations").select("id").eq("id", d))).toHaveLength(1);
    ok(await s.from("profiles").update({ active: false }).eq("id", gone.id).select("id"));
    expect(ok(await g.from("assistant_conversations").select("id").eq("id", d))).toHaveLength(0);
  });

  test("its owner renames and closes it, once; nobody else, and nothing but those two", async () => {
    const c = await talk(staff);
    expect(ok(await ot.from("assistant_conversations").update({ title: "Pris" }).eq("id", c).select("id"))).toHaveLength(0);
    expect((await st.from("assistant_conversations").update({ model: "claude-fable-5-2" }).eq("id", c)).error?.code).toBe("42501");
    expect((await st.from("assistant_conversations").update({ owner_id: other.id }).eq("id", c)).error?.code).toBe("42501");
    ok(await st.from("assistant_conversations").update({ title: "Retards", closed_at: new Date().toISOString() }).eq("id", c).select("id").single());
    expect(ok(await st.from("assistant_conversations").update({ closed_at: null }).eq("id", c).select("id"))).toHaveLength(0);
    expect((await append(staff, c, 0, [msg("Encore")])).error?.message).toBe("closed");
    expect((await hold(staff, c, 1)).error?.message).toBe("not_found");
  });
});

describe("only the server writes", () => {
  test("a signed-in person can add, change or delete no row of any table, nor call the functions", async () => {
    const c = await talk(staff);
    const u = ok(await hold(staff, c, 5)).id as string;
    ok(await append(staff, c, 0, [msg("Bonjour")]));
    const rows: Record<(typeof TABLES)[number], Record<string, unknown>> = {
      assistant_conversations: { owner_id: staff.id, title: "x", model: "m", prompt_version: "1" },
      assistant_messages: { conversation_id: c, seq: 2, ...msg("Faux", "assistant") },
      assistant_attachments: photo(c),
      assistant_usage: { person_id: staff.id, conversation_id: c, model: "m", cost_microusd: 0 },
    };
    for (const t of TABLES) {
      expect((await st.from(t).insert(rows[t])).error?.code, `insert ${t}`).toBe("42501");
      expect((await st.from(t).delete().not("id", "is", null)).error?.code, `delete ${t}`).toBe("42501");
    }
    expect((await st.from("assistant_messages").update({ content: [] }).eq("conversation_id", c)).error?.code).toBe("42501");
    expect((await st.from("assistant_usage").update({ cost_microusd: 0 }).eq("id", u)).error?.code).toBe("42501");
    for (const [fn, args] of [
      ["assistant_append", { p_person: staff.id, p_conversation: c, p_after: 1, p_messages: [msg("x")] }],
      ["assistant_hold", { p_person: staff.id, p_conversation: c, p_model: "m", p_max_cost: 0, p_person_cap: 1, p_company_cap: 1 }],
      ["assistant_start", { p_person: staff.id, p_title: "x", p_model: "m", p_prompt_version: "1", p_max_cost: 0, p_person_cap: 1, p_company_cap: 1 }],
      ["assistant_cap_reached", { p_person: staff.id, p_max_cost: 0, p_person_cap: 1, p_company_cap: 1 }],
      ["assistant_settle", { p_id: u, p_cost: 0, p_input: 0, p_cache_read: 0, p_cache_write: 0, p_output: 0, p_tools: [], p_latency_ms: 0, p_stop_reason: "" }],
    ] as const) {
      expect((await st.rpc(fn, args)).error?.code, fn).toBe("42501");
      expect((await anon().rpc(fn, args)).error?.code, `${fn}, visitor`).toBe("42501");
    }
  });

  test("not even the server changes or deletes a message", async () => {
    const c = await talk(staff);
    ok(await append(staff, c, 0, [msg("Bonjour")]));
    expect((await s.from("assistant_messages").update({ content: [] }).eq("conversation_id", c)).error?.code).toBe("42501");
    expect((await s.from("assistant_messages").delete().eq("conversation_id", c)).error?.code).toBe("42501");
  });
});

describe("adding messages", () => {
  test("they keep their order and their exact blocks", async () => {
    const c = await talk(staff);
    const thinking = { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "abc==" }, { type: "text", text: "Voilà" }] };
    expect(ok(await append(staff, c, 0, [msg("Un"), thinking]))).toBe(2);
    expect(ok(await append(staff, c, 2, [msg("Trois")]))).toBe(3);
    const all = ok(await st.from("assistant_messages").select("seq, role, content").eq("conversation_id", c).order("seq"));
    expect(all.map((m) => m.seq)).toEqual([1, 2, 3]);
    expect(all[1]).toMatchObject(thinking);
  });

  test("two tabs writing at once: one wins, the other is told", async () => {
    const c = await talk(staff);
    const r = await Promise.all([append(staff, c, 0, [msg("A")]), append(staff, c, 0, [msg("B")])]);
    expect(r.filter((x) => !x.error)).toHaveLength(1);
    expect(r.find((x) => x.error)?.error?.message).toBe("out_of_order");
  });

  test("a bad message refuses the whole batch, and nobody writes in another person's conversation", async () => {
    const c = await talk(staff);
    expect((await append(staff, c, 0, [msg("Bon"), msg("Faux", "tool")])).error).not.toBeNull();
    expect((await append(staff, c, 0, [msg("Bon"), { role: "user", content: [] }])).error).not.toBeNull();
    expect(ok(await st.from("assistant_messages").select("id").eq("conversation_id", c))).toHaveLength(0);
    expect((await append(other, c, 0, [msg("x")])).error?.message).toBe("not_found");
  });

  test("a photo sits in its own conversation's folder", async () => {
    const c = await talk(staff);
    expect((await s.from("assistant_attachments").insert({ ...photo(c), path: photo(crypto.randomUUID()).path })).error?.code).toBe("23514");
    expect((await s.from("assistant_attachments").insert({ ...photo(c), path: "../clients/x.webp" })).error?.code).toBe("23514");
  });
});

describe("the day's caps", () => {
  test("a call is held at its most, then settled once at its real cost", async () => {
    const c = await talk(staff);
    const id = ok(await hold(staff, c, 900)).id as string;
    const row = async () => ok(await s.from("assistant_usage").select("*").eq("id", id).single());
    expect(await row()).toMatchObject({ state: "open", cost_microusd: 900, person_id: staff.id });
    expect(ok(await settle(id, 120))).toBe(true);
    expect(await row()).toMatchObject({ state: "settled", cost_microusd: 120, input_tokens: 10, cache_read_tokens: 20, cache_write_tokens: 30, output_tokens: 40, tools: ["find"], latency_ms: 900, stop_reason: "end_turn" });
    expect((await settle(id, 0)).data).toBe(false);
    expect(await row()).toMatchObject({ cost_microusd: 120 });
  });

  test("the person's cap counts open and settled calls, and only theirs", async () => {
    const p = await makeUser("staff", "Plafond Assistant");
    const c = await talk(p);
    const a = ok(await hold(p, c, 600, 1000)).id as string;
    expect(ok(await hold(p, c, 600, 1000))).toEqual({ refused: "person" });
    ok(await settle(a, 400));
    expect(ok(await hold(p, c, 600, 1000))).toHaveProperty("id");
    expect(ok(await hold(p, c, 1, 1000))).toEqual({ refused: "person" });
    expect(ok(await hold(other, await talk(other), 1, 1000))).toHaveProperty("id");
  });

  test("ten calls at once never pass the cap together", async () => {
    const p = await makeUser("staff", "Rafale Assistant");
    const c = await talk(p);
    const r = await Promise.all(Array.from({ length: 10 }, () => hold(p, c, 300, 1000)));
    expect(r.filter((x) => ok(x).id)).toHaveLength(3);
  });

  test("the company's cap refuses a person who is under their own", async () => {
    const p = await makeUser("staff", "Atelier Assistant");
    const c = await talk(p);
    // a company cap of 0 is over whatever the day already holds
    expect(ok(await hold(p, c, 1, BIG, 0))).toEqual({ refused: "company" });
    expect(ok(await hold(p, c, 0, 0, BIG))).toHaveProperty("id");
  });

  test("over a cap no conversation starts, however often one tries (CON-434)", async () => {
    const p = await makeUser("staff", "Vide Assistant");
    const count = async () => ok(await s.from("assistant_conversations").select("id").eq("owner_id", p.id)).length;
    const c = ok(await start(p, 600, 1000)).id as string;
    expect(ok(await s.from("assistant_conversations").select("owner_id, title, model, prompt_version").eq("id", c).single()))
      .toEqual({ owner_id: p.id, title: "Test", model: "claude-opus-5-6", prompt_version: "1" });
    // starting holds nothing: the call does, and it still fits
    expect(ok(await hold(p, c, 600, 1000))).toHaveProperty("id");
    const tries = await Promise.all(Array.from({ length: 10 }, () => start(p, 600, 1000)));
    for (const t of tries) expect(ok(t)).toEqual({ refused: "person" });
    expect(ok(await start(p, 1, BIG, 0))).toEqual({ refused: "company" });
    expect((await start(p, -1)).error?.message).toBe("bad_amount");
    expect(await count()).toBe(1);
  });

  test("a person sees their own bill, the owner everyone's, a colleague and a visitor none of it", async () => {
    const id = ok(await hold(staff, await talk(staff), 7)).id as string;
    const seen = async (c: SupabaseClient) => ok(await c.from("assistant_usage").select("id").eq("id", id)).length;
    expect([await seen(st), await seen(ow), await seen(ot)]).toEqual([1, 1, 0]);
    expect((await anon().from("assistant_usage").select("id")).error?.code).toBe("42501");
  });

  test("the bill outlives the person; their conversations go with them", async () => {
    const p = await makeUser("staff", "Effacé Assistant");
    const c = await talk(p);
    ok(await append(p, c, 0, [msg("Bonjour")]));
    const id = ok(await hold(p, c, 5)).id as string;
    const { error } = await s.auth.admin.deleteUser(p.id);
    expect(error).toBeNull();
    expect(ok(await s.from("assistant_messages").select("id").eq("conversation_id", c))).toHaveLength(0);
    expect(ok(await s.from("assistant_usage").select("person_id, conversation_id, cost_microusd").eq("id", id).single()))
      .toEqual({ person_id: null, conversation_id: null, cost_microusd: 5 });
  });
});

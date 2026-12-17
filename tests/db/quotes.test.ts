import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let manager: TestUser, staff: TestUser;
let m: SupabaseClient, s: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const year = Number(new Intl.DateTimeFormat("en", { timeZone: "Africa/Casablanca", year: "numeric" }).format(new Date()));
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());

/** the data, or the error thrown (functions that return nothing give null) */
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const request = async () => {
  const { data, error } = await service().rpc("submit_request", { p: { source: "configurator", name: "Client Devis", phone: phone(), lang: "fr" } });
  if (error) throw error;
  return data![0] as { id: string; number: string };
};
const MIRROR = { kind: "item", label: "Miroir arche 60 × 90", detail: "Laiton brossé", qty: 1, unit_c: 240000 };
const DELIVERY = { kind: "delivery", label: "Livraison Oujda", qty: 1, unit_c: 15000 };

/** a request with a draft quote, read back with its id and version */
async function draft(c: SupabaseClient = s, lines: object[] = [MIRROR, DELIVERY]) {
  const r = await request();
  const number = ok(await c.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: lines })) as string;
  const q = ok(await c.from("quotes").select("*").eq("number", number).single());
  return { r, q };
}
async function sent(c: SupabaseClient = s) {
  const { r, q } = await draft(c);
  ok(await c.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  return { r, q: ok(await c.from("quotes").select("*").eq("id", q.id).single()) };
}
async function order(c: SupabaseClient = s) {
  const { r, q } = await sent(c);
  const number = ok(await c.rpc("accept_quote", { p_id: q.id, p_version: q.version })) as string;
  return { r, q, o: ok(await c.from("orders").select("*").eq("number", number).single()) };
}
const money = async (c: SupabaseClient, id: string) =>
  ok(await c.from("order_list").select("agreed_c, paid_c, held_c, left_c").eq("id", id).single());

beforeAll(async () => {
  manager = await makeUser("manager", "Gérant Devis");
  staff = await makeUser("staff", "Staff Devis");
  m = await signedIn(manager);
  s = await signedIn(staff);
});

describe("quotes", () => {
  test("a quote from a request gets its number, the request's client and lines, and a total", async () => {
    const { r, q } = await draft();
    expect(q.number).toMatch(new RegExp(`^DV-${year}-\\d{4}$`));
    expect(q).toMatchObject({ status: "draft", total_c: 255000, deposit_pct: 50 });
    const { data: lines } = await s.from("quote_lines").select("position, label, unit_c").eq("quote_id", q.id).order("position");
    expect(lines).toEqual([{ position: 1, label: MIRROR.label, unit_c: 240000 }, { position: 2, label: DELIVERY.label, unit_c: 15000 }]);
    const { data: ev } = await s.from("request_events").select("kind, meta").eq("request_id", r.id);
    expect(ev).toContainEqual({ kind: "quote", meta: { action: "draft", number: q.number } });
  });

  test("a new quote never starts with a discount, even when the lines bring one", async () => {
    const { q } = await draft(s, [{ ...MIRROR, discount_c: 50000 }]);
    expect(q.total_c).toBe(240000);
  });

  test("saving replaces the lines and recounts; a stale save is refused", async () => {
    const { q } = await draft();
    const v = ok(await s.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [{ ...MIRROR, qty: 2 }], lead_time: "3 semaines", deposit_pct: 30, valid_until: today } })) as number;
    const after = ok(await s.from("quotes").select("total_c, lead_time, deposit_pct, version").eq("id", q.id).single());
    expect(after).toEqual({ total_c: 480000, lead_time: "3 semaines", deposit_pct: 30, version: v });
    const again = await s.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [MIRROR] } });
    expect(again.error?.message).toBe("stale");
  });

  test("staff can't give a discount, but keep the manager's as it is", async () => {
    const { q } = await draft();
    const staffTry = await s.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [{ ...MIRROR, discount_c: 20000 }] } });
    expect(staffTry.error?.message).toBe("discount_manager");
    ok(await m.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [{ ...MIRROR, discount_c: 20000 }] } }));
    const [line] = ok(await s.from("quote_lines").select("id").eq("quote_id", q.id));
    const now = ok(await s.from("quotes").select("version, total_c").eq("id", q.id).single());
    expect(now.total_c).toBe(220000);
    // the same discount, sent back by staff with the line's id, is fine
    ok(await s.rpc("save_quote", { p_id: q.id, p_version: now.version, p: { lines: [{ ...MIRROR, id: line.id, discount_c: 20000, qty: 1 }] } }));
    const v2 = ok(await s.from("quotes").select("version").eq("id", q.id).single()).version;
    const bigger = await s.rpc("save_quote", { p_id: q.id, p_version: v2, p: { lines: [{ ...MIRROR, id: line.id, discount_c: 30000 }] } });
    expect(bigger.error?.message).toBe("discount_manager");
  });

  test("a discount can't be bigger than its line", async () => {
    const { q } = await draft(m);
    const r = await m.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [{ ...MIRROR, discount_c: 999999 }] } });
    expect(r.error?.code).toBe("23514");
  });

  test("sending moves the request to 'quoted', counts as a reply and locks the quote", async () => {
    const { r, q } = await sent();
    expect(q).toMatchObject({ status: "sent", sent_by: "whatsapp" });
    const req = ok(await s.from("requests").select("status, first_reply_at").eq("id", r.id).single());
    expect(req.status).toBe("quoted");
    expect(req.first_reply_at).not.toBeNull();
    const edit = await s.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [MIRROR] } });
    expect(edit.error?.message).toBe("not_draft");
  });

  test("an empty or expired quote can't be sent", async () => {
    const { q } = await draft(s, []);
    expect((await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "email" })).error?.message).toBe("empty_quote");
    const { q: q2 } = await draft();
    const v = ok(await s.rpc("save_quote", { p_id: q2.id, p_version: q2.version, p: { lines: [MIRROR], valid_until: "2020-01-01" } })) as number;
    expect((await s.rpc("send_quote", { p_id: q2.id, p_version: v, p_channel: "email" })).error?.message).toBe("expired");
  });

  test("a new version copies the quote; sending it retires the old one; a double tap gives one draft", async () => {
    const { q } = await sent();
    const n1 = ok(await s.rpc("revise_quote", { p_id: q.id })) as string;
    const n2 = ok(await s.rpc("revise_quote", { p_id: q.id })) as string;
    expect(n2).toBe(n1);
    const v2 = ok(await s.from("quotes").select("*").eq("number", n1).single());
    expect(v2).toMatchObject({ status: "draft", replaces: q.id, total_c: q.total_c });
    ok(await s.rpc("send_quote", { p_id: v2.id, p_version: v2.version, p_channel: "email" }));
    expect(ok(await s.from("quotes").select("status").eq("id", q.id).single()).status).toBe("superseded");
  });

  test("accepting makes one order with the price frozen and the deposit rounded", async () => {
    const { r, q } = await sent();
    const number = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: q.version })) as string;
    expect(number).toMatch(new RegExp(`^C-${year}-\\d{4}$`));
    // a second tap (or a second person) gets the same order
    expect(ok(await s.rpc("accept_quote", { p_id: q.id, p_version: q.version }))).toBe(number);
    const o = ok(await s.from("orders").select("*").eq("number", number).single());
    expect(o).toMatchObject({ agreed_c: 255000, deposit_c: 127500, status: "confirmed", quote_id: q.id, request_id: r.id });
    expect((await s.from("order_items").select("id").eq("order_id", o.id)).data).toHaveLength(2);
    expect(ok(await s.from("requests").select("status").eq("id", r.id).single()).status).toBe("won");
    expect(ok(await s.from("quotes").select("status").eq("id", q.id).single()).status).toBe("accepted");
  });

  test("the deposit rounds half up to the centime", async () => {
    const { q } = await draft(s, [{ ...MIRROR, unit_c: 333 }]);
    const v = ok(await s.rpc("save_quote", { p_id: q.id, p_version: q.version, p: { lines: [{ ...MIRROR, unit_c: 333 }], deposit_pct: 50 } })) as number;
    ok(await s.rpc("send_quote", { p_id: q.id, p_version: v, p_channel: "other" }));
    const n = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: v + 1 })) as string;
    expect(ok(await s.from("orders").select("deposit_c").eq("number", n).single()).deposit_c).toBe(167);
  });

  test("a quote straight from a client's card (showroom) works without a request", async () => {
    const { data: c } = await service().from("clients").insert({ name: "Showroom", phone: phone() }).select("id").single();
    const n = ok(await s.rpc("create_quote", { p_client: c!.id, p_request: null, p_lines: [MIRROR] })) as string;
    const q = ok(await s.from("quotes").select("client_id, request_id").eq("number", n).single());
    expect(q).toEqual({ client_id: c!.id, request_id: null });
  });

  test("a refused quote keeps its reason", async () => {
    const { q } = await sent();
    ok(await s.rpc("decline_quote", { p_id: q.id, p_reason: "Trop cher" }));
    expect(ok(await s.from("quotes").select("status, decline_reason").eq("id", q.id).single())).toEqual({ status: "declined", decline_reason: "Trop cher" });
  });
});

describe("saving a quote's lines (CON-242)", () => {
  // what the activity log holds for this quote's lines: one row per line written
  const logged = async (ids: string[]) =>
    ok(await service().from("activity").select("action, row_id").eq("table_name", "quote_lines").in("row_id", ids).order("id"));
  const lines = async (id: string) => ok(await s.from("quote_lines").select("id, position, label, qty, unit_c").eq("quote_id", id).order("position"));
  const save = async (id: string, payload: object[]) => {
    const { version } = ok(await s.from("quotes").select("version").eq("id", id).single());
    ok(await s.rpc("save_quote", { p_id: id, p_version: version, p: { lines: payload } }));
  };

  test("a save that changes no line writes no line, and keeps their ids", async () => {
    const { q } = await draft();
    await save(q.id, [MIRROR, DELIVERY]);
    const first = await lines(q.id);
    const before = (await logged(first.map((l) => l.id))).length;
    await save(q.id, first.map((l) => ({ ...l, kind: l.position === 1 ? "item" : "delivery", detail: l.position === 1 ? MIRROR.detail : null })));
    expect(await lines(q.id)).toEqual(first);
    expect((await logged(first.map((l) => l.id))).length).toBe(before);
  });

  test("only the line that changed is written; a new line is added, a removed one deleted", async () => {
    const { q } = await draft();
    await save(q.id, [MIRROR, DELIVERY]);
    const [a, b] = await lines(q.id);
    const start = (await logged([a.id, b.id])).length;
    await save(q.id, [{ ...MIRROR, id: a.id, qty: 3 }, { kind: "install", label: "Pose", qty: 1, unit_c: 30000 }]);
    const now = await lines(q.id);
    expect(now.map((l) => [l.id === a.id, l.qty, l.label])).toEqual([[true, 3, MIRROR.label], [false, 1, "Pose"]]);
    const log = (await logged([a.id, b.id, now[1].id])).slice(start);
    expect(log.map((r) => `${r.action} ${r.row_id === a.id ? "a" : r.row_id === b.id ? "b" : "new"}`).sort()).toEqual(["delete b", "insert new", "update a"]);
    expect(ok(await s.from("quotes").select("total_c").eq("id", q.id).single()).total_c).toBe(3 * MIRROR.unit_c + 30000);
  });

  test("lines that swap places keep their ids and their new order", async () => {
    const { q } = await draft();
    await save(q.id, [MIRROR, DELIVERY]);
    const [a, b] = await lines(q.id);
    await save(q.id, [{ ...DELIVERY, id: b.id }, { ...MIRROR, id: a.id }]);
    expect((await lines(q.id)).map((l) => l.id)).toEqual([b.id, a.id]);
  });

  test("an id from another quote is never taken over: the line is added as a new one", async () => {
    const { q: one } = await draft();
    const { q: two } = await draft();
    await save(one.id, [MIRROR]);
    const [theirs] = await lines(one.id);
    await save(two.id, [{ ...DELIVERY, id: theirs.id }]);
    expect(await lines(one.id)).toEqual([theirs]);
    const [mine] = await lines(two.id);
    expect(mine.id).not.toBe(theirs.id);
    expect(mine.label).toBe(DELIVERY.label);
  });
});

describe("payments", () => {
  test("a deposit and the balance bring 'left to pay' to zero; more is refused", async () => {
    const { o } = await order();
    ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "transfer", p_amount: 127500, p_on: today, p_note: null }));
    expect(await money(s, o.id)).toEqual({ agreed_c: 255000, paid_c: 127500, held_c: 0, left_c: 127500 });
    const over = await s.rpc("record_payment", { p_order: o.id, p_kind: "balance", p_method: "cash", p_amount: 127501, p_on: today, p_note: null });
    expect(over.error).toMatchObject({ message: "over_left", details: "127500" });
    ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "balance", p_method: "cash", p_amount: 127500, p_on: today, p_note: null }));
    expect((await money(s, o.id)).left_c).toBe(0);
    const { data: ev } = await s.from("order_events").select("kind").eq("order_id", o.id);
    expect(ev!.filter((e) => e.kind === "payment")).toHaveLength(2);
  });

  test("cash on delivery waits with the courier until they pay the atelier", async () => {
    const { o } = await order();
    const pid = ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "balance", p_method: "cod", p_amount: 100000, p_on: today, p_note: "Amana" })) as string;
    expect(await money(s, o.id)).toMatchObject({ paid_c: 0, held_c: 100000, left_c: 155000 });
    ok(await s.rpc("courier_paid", { p_payment: pid, p_on: today }));
    expect(await money(s, o.id)).toMatchObject({ paid_c: 100000, held_c: 0 });
  });

  test("a date in the future is refused", async () => {
    const { o } = await order();
    const r = await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 100, p_on: "2999-01-01", p_note: null });
    expect(r.error?.message).toBe("future_date");
  });

  test("refunds and striking out a payment are the manager's", async () => {
    const { o } = await order();
    const pid = ok(await s.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 50000, p_on: today, p_note: null })) as string;
    expect((await s.rpc("record_payment", { p_order: o.id, p_kind: "refund", p_method: "cash", p_amount: 100, p_on: today, p_note: null })).error?.message).toBe("manager_only");
    expect((await s.rpc("void_payment", { p_payment: pid, p_reason: "Erreur" })).error?.message).toBe("manager_only");
    expect((await m.rpc("record_payment", { p_order: o.id, p_kind: "refund", p_method: "cash", p_amount: 60000, p_on: today, p_note: null })).error?.message).toBe("over_paid");
    ok(await m.rpc("record_payment", { p_order: o.id, p_kind: "refund", p_method: "cash", p_amount: 10000, p_on: today, p_note: null }));
    expect((await money(m, o.id)).paid_c).toBe(40000);
    ok(await m.rpc("void_payment", { p_payment: pid, p_reason: "Saisi deux fois" }));
    expect((await money(m, o.id)).paid_c).toBe(-10000);
  });

  test("nobody writes payments directly", async () => {
    const { o } = await order();
    const r = await m.from("payments").insert({ order_id: o.id, kind: "deposit", method: "cash", amount_c: 100, received_on: today });
    expect(r.error?.code).toBe("42501");
  });
});

describe("orders", () => {
  test("staff move the steps; the status change goes in the timeline", async () => {
    const { o } = await order();
    ok(await s.from("orders").update({ status: "in_production", due_on: today }).eq("id", o.id).select("id"));
    const { data: ev } = await s.from("order_events").select("kind, meta").eq("order_id", o.id).order("id");
    expect(ev!.map((e) => e.kind)).toEqual(["created", "status", "due"]);
  });

  test("staff can't change the price, cancel, or touch frozen columns", async () => {
    const { o } = await order();
    expect((await s.rpc("change_price", { p_order: o.id, p_version: o.version, p_amount: 1, p_reason: "x" })).error?.message).toBe("manager_only");
    expect((await s.rpc("cancel_order", { p_order: o.id, p_version: o.version, p_reason: "x", p_outcome: null })).error?.message).toBe("manager_only");
    expect((await s.from("orders").update({ status: "cancelled" }).eq("id", o.id)).error?.message).toBe("cancel_manager");
    expect((await s.from("orders").update({ agreed_c: 1 }).eq("id", o.id)).error?.code).toBe("42501");
  });

  test("the manager changes the price with a reason, never below what's paid", async () => {
    const { o } = await order(m);
    ok(await m.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 100000, p_on: today, p_note: null }));
    expect((await m.rpc("change_price", { p_order: o.id, p_version: o.version, p_amount: 200000, p_reason: "" })).error?.message).toBe("reason_needed");
    expect((await m.rpc("change_price", { p_order: o.id, p_version: o.version, p_amount: 50000, p_reason: "Geste" })).error?.message).toBe("below_paid");
    ok(await m.rpc("change_price", { p_order: o.id, p_version: o.version, p_amount: 200000, p_reason: "Geste commercial" }));
    expect(ok(await m.from("orders").select("agreed_c").eq("id", o.id).single()).agreed_c).toBe(200000);
    const stale = await m.rpc("change_price", { p_order: o.id, p_version: o.version, p_amount: 210000, p_reason: "Encore" });
    expect(stale.error?.message).toBe("stale");
  });

  test("cancelling with money paid needs to say what happens to it", async () => {
    const { o } = await order(m);
    ok(await m.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 100000, p_on: today, p_note: null }));
    expect((await m.rpc("cancel_order", { p_order: o.id, p_version: o.version, p_reason: "Client parti", p_outcome: null })).error?.message).toBe("outcome_needed");
    ok(await m.rpc("cancel_order", { p_order: o.id, p_version: o.version, p_reason: "Client parti", p_outcome: "kept" }));
    const after = ok(await m.from("orders").select("status, deposit_outcome").eq("id", o.id).single());
    expect(after).toEqual({ status: "cancelled", deposit_outcome: "kept" });
    expect((await m.rpc("record_payment", { p_order: o.id, p_kind: "balance", p_method: "cash", p_amount: 100, p_on: today, p_note: null })).error?.message).toBe("order_cancelled");
  });
});

describe("who sees what", () => {
  test("visitors and the manager's password alone read nothing and call nothing", async () => {
    const { o, q } = await order();
    for (const c of [anon(), await signedIn(manager, { secondStep: false })]) {
      for (const t of ["quotes", "quote_lines", "orders", "order_items", "payments", "order_events", "order_list", "quote_list"]) {
        const { data } = await c.from(t).select("*").limit(5);
        expect(data ?? [], t).toEqual([]);
      }
      const r = await c.rpc("accept_quote", { p_id: q.id, p_version: q.version });
      expect(r.error).not.toBeNull();
      const p = await c.rpc("record_payment", { p_order: o.id, p_kind: "deposit", p_method: "cash", p_amount: 1, p_on: today, p_note: null });
      expect(p.error).not.toBeNull();
    }
  });

  test("the internal helpers are closed to everyone", async () => {
    expect((await s.rpc("next_number", { p_kind: "C" })).error?.code).toBe("42501");
    expect((await s.rpc("put_quote_lines", { p_quote: "00000000-0000-0000-0000-000000000000", p_lines: [] })).error?.code).toBe("42501");
  });

  test("a timeline note is signed by its author", async () => {
    const { o } = await order();
    ok(await s.from("order_events").insert({ order_id: o.id, kind: "note", body: "Client rappellera" }).select("id"));
    expect((await s.from("order_events").insert({ order_id: o.id, kind: "payment", body: "x" })).error).not.toBeNull();
    const { data } = await s.from("order_events").select("actor").eq("order_id", o.id).eq("kind", "note").single();
    expect(data!.actor).toBe(staff.id);
  });
});

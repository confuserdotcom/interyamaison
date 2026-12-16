// One money ledger (CON-52, ADR 0020): a payment on a web order is a `payments` row. The dashboard
// sees it the day it arrives, converting the web order links the rows (never copies them), and a
// card payment after conversion lands on the atelier order too.
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { anon, makeUser, service, signedIn } from "./clients";

let staff: SupabaseClient;
let manager: SupabaseClient;
let artisan: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const tx = () => `cmi-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};

/** a web order of 4 250 MAD with a 900 MAD deposit (centimes, as checkout writes it since CON-210) */
async function shopOrder(over: Record<string, unknown> = {}) {
  const ref = `INT-L${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
  return ok(await service().from("shop_orders").insert({
    ref, payment_method: "card", customer_name: "Client Registre", phone: phone(), city: "Oujda", zone: "oujda",
    lines: [{ id: "l1", kind: "product", slug: "miroir-arche", title: "Miroir Arche", qty: 1, unit: 4200, estimate: false }],
    subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000, ...over,
  }).select("id, ref, version, phone").single()) as { id: string; ref: string; version: number; phone: string };
}
const card = (ref: string, amountC: number, ext = tx()) =>
  service().rpc("record_shop_cmi_payment", { p_ref: ref, p_amount_c: amountC, p_external_id: ext });
const record = (c: SupabaseClient, ref: string, amountC: number, method = "cash", on = today()) =>
  c.rpc("record_shop_payment", { p_ref: ref, p_method: method, p_amount_c: amountC, p_on: on, p_note: "test" });
const shop = async (ref: string) =>
  ok(await service().from("shop_orders").select("paid_c, payment_status, status, version").eq("ref", ref).single()) as {
    paid_c: number; payment_status: string; status: string; version: number;
  };
const rows = async (shopId: string) =>
  ok(await service().from("payments").select("id, order_id, kind, method, amount_c, state, external_id, voided_at")
    .eq("shop_order_id", shopId).order("created_at")) as {
    id: string; order_id: string | null; kind: string; method: string; amount_c: number; state: string; external_id: string | null; voided_at: string | null;
  }[];
/** what the atelier order shows as paid (order_money) */
const paidC = async (orderId: string) => (ok(await service().rpc("order_money", { p_order: orderId })) as { paid_c: number }).paid_c;
/** today's "Collected" on the dashboard (manager only) */
const received = async () =>
  (ok(await manager.rpc("dashboard", { p_from: today(), p_to: today() })) as {
    money: { received_c: number; by_method: { method: string; c: number }[] };
  }).money;
const convert = async (o: { ref: string }) => {
  const s = await shop(o.ref);
  const row = ok(await service().from("shop_orders").select("phone").eq("ref", o.ref).single()) as { phone: string };
  return ok(await staff.rpc("convert_shop_order", { p_ref: o.ref, p_version: s.version, p_phone: row.phone })) as string;
};

beforeAll(async () => {
  staff = await signedIn(await makeUser("staff", "Staff Registre"));
  manager = await signedIn(await makeUser("manager", "Manager Registre"));
  artisan = await signedIn(await makeUser("artisan", "Artisan Registre"));
});

describe("card payments on a web order", () => {
  test("write a ledger row the dashboard counts, deposit then balance", async () => {
    const o = await shopOrder();
    const before = await received();
    const id = tx();
    expect((await card(o.ref, 90000, id)).data).toBe("recorded");
    expect((await card(o.ref, 90000, id)).data).toBe("already");
    expect((await card(o.ref, 335000)).data).toBe("recorded");
    const r = await rows(o.id);
    expect(r.map((x) => [x.order_id, x.kind, x.method, x.amount_c, x.state])).toEqual([
      [null, "deposit", "cmi", 90000, "received"],
      [null, "balance", "cmi", 335000, "received"],
    ]);
    expect(r[0].external_id).toBe(id);
    expect(await shop(o.ref)).toMatchObject({ paid_c: 425000, payment_status: "paid", status: "deposit_paid" });
    const after = await received();
    expect(after.received_c - before.received_c).toBe(425000);
    const cmi = (m: typeof before) => m.by_method.find((x) => x.method === "cmi")?.c ?? 0;
    expect(cmi(after) - cmi(before)).toBe(425000);
  });
});

describe("record_shop_payment (staff, cash and the like)", () => {
  test("records a row, moves paid and the status; voiding takes it back", async () => {
    const o = await shopOrder({ payment_method: "cod" });
    const pid = ok(await record(staff, o.ref, 90000, "cash")) as string;
    expect(await shop(o.ref)).toMatchObject({ paid_c: 90000, payment_status: "deposit_paid", status: "deposit_paid" });
    // only a manager voids, with a reason; no order event is needed for a web-only row
    expect((await staff.rpc("void_payment", { p_payment: pid, p_reason: "erreur" })).error?.message).toBe("manager_only");
    ok(await manager.rpc("void_payment", { p_payment: pid, p_reason: "saisi deux fois" }));
    expect(await shop(o.ref)).toMatchObject({ paid_c: 0, payment_status: "unpaid", status: "deposit_paid" });
    expect((await rows(o.id))[0].voided_at).not.toBeNull();
  });

  test("refuses card, centimes, a future date, more than what is left, cancelled, and people without the right", async () => {
    const o = await shopOrder({ payment_method: "cod" });
    expect((await record(staff, o.ref, 90000, "cmi")).error?.message).toBe("bad_method");
    expect((await record(staff, o.ref, 90050)).error?.message).toBe("bad_amount");
    expect((await record(staff, o.ref, 90000, "cash", "2999-01-01")).error?.message).toBe("future_date");
    expect((await record(staff, o.ref, 425100)).error?.message).toBe("over_left");
    expect((await record(artisan, o.ref, 90000)).error).not.toBeNull();
    expect((await record(anon(), o.ref, 90000)).error).not.toBeNull();
    const c = await shopOrder({ status: "cancelled" });
    expect((await record(staff, c.ref, 90000)).error?.message).toBe("order_cancelled");
  });

  test("staff can no longer type the paid total or the payment status by hand", async () => {
    const o = await shopOrder();
    const { error } = await staff.from("shop_orders").update({ paid_c: 425000 }).eq("ref", o.ref);
    expect(error).not.toBeNull();
    expect((await shop(o.ref)).paid_c).toBe(0);
    expect((await staff.from("shop_orders").update({ payment_status: "paid" }).eq("ref", o.ref)).error).not.toBeNull();
    expect((await shop(o.ref)).payment_status).toBe("unpaid");
    // the other fields staff work stay writable
    ok(await staff.from("shop_orders").update({ staff_note: "rappeler" }).eq("ref", o.ref).select("id"));
  });
});

describe("converting a web order", () => {
  test("links its rows to the atelier order, counted once; a later card payment lands there too", async () => {
    const o = await shopOrder();
    expect((await card(o.ref, 90000)).data).toBe("recorded");
    const before = await received();
    const number = await convert(o);
    const order = ok(await service().from("orders").select("id").eq("number", number).single()) as { id: string };
    expect((await rows(o.id)).map((r) => r.order_id)).toEqual([order.id]);
    expect(await paidC(order.id)).toBe(90000);
    // conversion moved no money: the dashboard total did not change
    expect((await received()).received_c).toBe(before.received_c);
    const ev = ok(await service().from("order_events").select("meta").eq("order_id", order.id).eq("kind", "created").single()) as {
      meta: Record<string, unknown>;
    };
    expect(ev.meta).toMatchObject({ shop_order: o.ref, web_paid_c: 90000, web_unrecorded_c: 0 });

    // the balance by card, after conversion
    expect((await card(o.ref, 335000)).data).toBe("recorded");
    expect((await rows(o.id)).map((r) => r.order_id)).toEqual([order.id, order.id]);
    expect(await paidC(order.id)).toBe(425000);
    expect(ok(await service().from("order_events").select("kind").eq("order_id", order.id).eq("kind", "payment"))).toHaveLength(1);
    expect(await shop(o.ref)).toMatchObject({ paid_c: 425000, payment_status: "paid" });

    // from now on staff record money on the atelier order
    expect((await record(staff, o.ref, 10000)).error?.message).toBe("converted");
  });

  test("money typed before the ledger is named on the event, never invented as a payment", async () => {
    const o = await shopOrder({ payment_method: "cod" });
    // a web order from before this change: 500 MAD typed by hand, no row
    ok(await service().from("shop_orders").update({ paid_c: 50000 }).eq("ref", o.ref).select("id"));
    ok(await record(staff, o.ref, 40000));
    expect((await shop(o.ref)).paid_c).toBe(90000);
    expect(ok(await staff.rpc("shop_unrecorded_c", { p_shop: o.id }))).toBe(50000);
    const number = await convert(o);
    const order = ok(await service().from("orders").select("id").eq("number", number).single()) as { id: string };
    const ev = ok(await service().from("order_events").select("meta").eq("order_id", order.id).eq("kind", "created").single()) as {
      meta: Record<string, unknown>;
    };
    expect(ev.meta).toMatchObject({ web_paid_c: 90000, web_unrecorded_c: 50000 });
    expect(await paidC(order.id)).toBe(40000);
  });
});

describe("the ledger's own rules", () => {
  test("a row needs an order, and a web row is whole dirhams", async () => {
    const o = await shopOrder();
    const base = { kind: "other", method: "cash", received_on: today(), state: "received" };
    expect((await service().from("payments").insert({ ...base, amount_c: 10000 })).error?.message).toMatch(/payments_has_order/);
    expect((await service().from("payments").insert({ ...base, shop_order_id: o.id, amount_c: 10050 })).error?.message)
      .toMatch(/payments_shop_whole_dirhams/);
  });
});

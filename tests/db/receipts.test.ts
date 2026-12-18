// A client's payment receipt (CON-298, ADR 0027): sent by the server for the order page, never money
// by itself, read by who may see sales, decided once by who may record payments.
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { anon, makeUser, service, signedIn } from "./clients";

let staff: SupabaseClient;
let artisan: SupabaseClient;
let accountant: SupabaseClient;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
// Orders this file makes. Closed at the end, so their receipts do not fill the admin's Today for the
// browser tests that run on the same database afterwards.
const made: string[] = [];
const path = () => `rcp/${randomUUID()}.jpg`;

async function shopOrder(over: Record<string, unknown> = {}) {
  const ref = `INT-R${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
  const o = ok(await service().from("shop_orders").insert({
    ref, payment_method: "transfer", customer_name: "Client Reçu", phone: `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`, city: "Oujda", zone: "oujda",
    lines: [{ id: "l1", kind: "product", slug: "miroir-arche", title: "Miroir Arche", qty: 1, unit: 4200, estimate: false }],
    subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000, ...over,
  }).select("id, ref").single()) as { id: string; ref: string };
  made.push(o.id);
  return o;
}
const add = (ref: string, p = path()) => service().rpc("add_shop_receipt", { p_ref: ref, p_path: p, p_mime: "image/jpeg", p_size: 1200 });
const confirm = (c: SupabaseClient, id: string, amountC = 90000, on = today()) => c.rpc("confirm_shop_receipt", { p_id: id, p_amount_c: amountC, p_on: on });
const shop = async (id: string) => ok(await service().from("shop_orders").select("paid_c, payment_status, status, version").eq("id", id).single()) as { paid_c: number; payment_status: string; status: string; version: number };
const row = async (id: string) => ok(await service().from("shop_receipts").select("*").eq("id", id).single()) as Record<string, unknown>;

afterAll(async () => {
  if (made.length) ok(await service().from("shop_orders").update({ status: "cancelled" }).in("id", made).select("id"));
});

beforeAll(async () => {
  staff = await signedIn(await makeUser("staff", "Staff Reçus"));
  artisan = await signedIn(await makeUser("artisan", "Artisan Reçus"));
  accountant = await signedIn(await makeUser("accountant", "Comptable Reçus"));
});

describe("sending a receipt", () => {
  test("keeps the amount asked for, and does not move the money", async () => {
    const o = await shopOrder();
    const id = ok(await add(o.ref)) as string;
    expect(await row(id)).toMatchObject({ status: "waiting", expected_c: 90000, payment_id: null });
    expect(await shop(o.id)).toMatchObject({ paid_c: 0, payment_status: "unpaid" });
  });

  test("one at a time; refused for a cancelled, paid or card order, and for an unknown one", async () => {
    const o = await shopOrder();
    ok(await add(o.ref));
    expect((await add(o.ref)).error?.message).toBe("one_waiting");
    expect((await add((await shopOrder({ status: "cancelled" })).ref)).error?.message).toBe("order_cancelled");
    expect((await add((await shopOrder({ payment_method: "card" })).ref)).error?.message).toBe("bad_method");
    expect((await add((await shopOrder({ paid_c: 425000 })).ref)).error?.message).toBe("already_paid");
    expect((await add("INT-NOPE22")).error?.message).toBe("not_found");
  });

  test("a path outside the receipts' own shape is refused", async () => {
    const o = await shopOrder();
    expect((await add(o.ref, "req/../../work/secret.jpg")).error).toBeTruthy();
  });

  test("only the server can send one, and nobody writes the table", async () => {
    const o = await shopOrder();
    for (const c of [anon(), staff]) {
      expect((await c.rpc("add_shop_receipt", { p_ref: o.ref, p_path: path(), p_mime: "image/jpeg", p_size: 1 })).error).toBeTruthy();
      expect((await c.from("shop_receipts").insert({ shop_order_id: o.id, path: path(), mime: "image/jpeg", size: 1, expected_c: 1 })).error).toBeTruthy();
      expect((await c.from("shop_receipts").update({ status: "confirmed" }).eq("shop_order_id", o.id)).error).toBeTruthy();
    }
  });
});

describe("deciding", () => {
  test("who sees sales reads it; a visitor and an artisan do not", async () => {
    const o = await shopOrder();
    const id = ok(await add(o.ref)) as string;
    expect((await staff.from("shop_receipts").select("id").eq("id", id)).data).toHaveLength(1);
    expect((await artisan.from("shop_receipts").select("id").eq("id", id)).data ?? []).toHaveLength(0);
    expect((await anon().from("shop_receipts").select("id").eq("id", id)).data ?? []).toHaveLength(0);
    for (const c of [anon(), artisan]) {
      expect((await confirm(c, id)).error).toBeTruthy();
      expect((await c.rpc("refuse_shop_receipt", { p_id: id, p_reason: "x" })).error).toBeTruthy();
    }
    expect((await accountant.from("shop_receipts").select("id").eq("id", id)).data).toHaveLength(1);
    expect(await row(id)).toMatchObject({ status: "waiting" });
  });

  test("confirming writes one payment and cannot be done twice", async () => {
    const o = await shopOrder({ payment_method: "cashplus" });
    const id = ok(await add(o.ref)) as string;
    const pid = ok(await confirm(staff, id)) as string;
    expect(await shop(o.id)).toMatchObject({ paid_c: 90000, payment_status: "deposit_paid", status: "deposit_paid" });
    expect(await row(id)).toMatchObject({ status: "confirmed", payment_id: pid });
    const pay = ok(await service().from("payments").select("kind, method, amount_c, note").eq("id", pid).single());
    expect(pay).toEqual({ kind: "deposit", method: "transfer", amount_c: 90000, note: "CashPlus, reçu du client vérifié" });
    expect((await confirm(staff, id)).error?.message).toBe("receipt_decided");
    // the rest can then be sent, and asks for what is left
    const next = ok(await add(o.ref)) as string;
    expect(await row(next)).toMatchObject({ expected_c: 335000 });
  });

  test("never more than what is left, never a date to come", async () => {
    const o = await shopOrder();
    const id = ok(await add(o.ref)) as string;
    expect((await confirm(staff, id, 425100)).error?.message).toBe("over_left");
    expect((await confirm(staff, id, 0)).error?.message).toBe("bad_amount");
    expect((await confirm(staff, id, 90000, "2999-01-01")).error?.message).toBe("future_date");
    expect(await shop(o.id)).toMatchObject({ paid_c: 0 });
  });

  test("refusing needs a reason, moves no money, and lets the client send another", async () => {
    const o = await shopOrder();
    const id = ok(await add(o.ref)) as string;
    expect((await staff.rpc("refuse_shop_receipt", { p_id: id, p_reason: "  " })).error?.message).toBe("reason_needed");
    const r = await staff.rpc("refuse_shop_receipt", { p_id: id, p_reason: "Montant illisible" });
    expect(r.error).toBeNull();
    expect(await row(id)).toMatchObject({ status: "refused", reason: "Montant illisible", payment_id: null });
    expect(await shop(o.id)).toMatchObject({ paid_c: 0 });
    expect((await add(o.ref)).error).toBeNull();
  });

  test("once it is an atelier order, the money lands there too, up to what is left there", async () => {
    const o = await shopOrder();
    const id = ok(await add(o.ref)) as string;
    const s = await shop(o.id);
    const phone = (ok(await service().from("shop_orders").select("phone").eq("id", o.id).single()) as { phone: string }).phone;
    const number = ok(await staff.rpc("convert_shop_order", { p_ref: o.ref, p_version: s.version, p_phone: phone })) as string;
    const atelier = ok(await service().from("orders").select("id").eq("number", number).single()) as { id: string };
    // 4 200 DH typed by hand in the atelier order: only 50 DH are left
    ok(await staff.rpc("record_payment", { p_order: atelier.id, p_kind: "balance", p_method: "cash", p_amount: 420000, p_on: today(), p_note: "" }));
    expect((await confirm(staff, id, 90000)).error?.message).toBe("over_left");
    const pid = ok(await confirm(staff, id, 5000)) as string;
    const pay = ok(await service().from("payments").select("order_id, shop_order_id").eq("id", pid).single());
    expect(pay).toEqual({ order_id: atelier.id, shop_order_id: o.id });
  });
});

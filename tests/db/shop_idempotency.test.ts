// An order sent twice is stored once (CON-393): the same idempotency key, sent twice at the same
// moment, gives one row; the second insert fails on the named constraint, which is what
// storeOrder reads to answer the first ref. Orders without a key are not held back by it.
import { describe, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { service } from "./clients";

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const newRef = () => `INT-I${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
const row = (key: string | null, p: string) => ({
  ref: newRef(), payment_method: "cod", customer_name: "Client Deux Fois", phone: p, city: "Oujda", zone: "oujda",
  lines: [], subtotal_c: 10000, delivery_c: 0, total_c: 10000, idempotency_key: key,
});

describe("shop_orders.idempotency_key", () => {
  test("the same key sent twice at once: one row, and the other insert names the constraint", async () => {
    const key = randomUUID(), p = phone();
    const [a, b] = await Promise.all([1, 2].map(() => service().from("shop_orders").insert(row(key, p) as never)));
    const errors = [a.error, b.error].filter(Boolean);
    expect(errors).toHaveLength(1);
    expect(errors[0]!.code).toBe("23505");
    expect(errors[0]!.message).toContain("shop_orders_idempotency_key_unique");
    const { data } = await service().from("shop_orders").select("ref").eq("phone", p);
    expect(data).toHaveLength(1);
    const { data: first } = await service().from("shop_orders").select("ref").eq("idempotency_key", key).maybeSingle();
    expect(first?.ref).toBe(data![0].ref);
  });

  test("orders without a key are never held back by it", async () => {
    const p = phone();
    expect((await service().from("shop_orders").insert(row(null, p) as never)).error).toBeNull();
    expect((await service().from("shop_orders").insert(row(null, p) as never)).error).toBeNull();
    expect((await service().from("shop_orders").select("ref").eq("phone", p)).data).toHaveLength(2);
  });
});

// Web-shop card payments (CON-192, ADR 0018): CMI's call is recorded in one locked step, so two
// payments at once both count, a repeat counts once, and nothing is taken that the order does not owe.
import { describe, expect, test } from "vitest";
import { anon, service } from "./clients";

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const tx = () => `cmi-shop-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** a card web order of 4 250 MAD with a 900 MAD deposit (centimes, as checkout writes it since CON-210) */
async function shopOrder(over: Record<string, unknown> = {}) {
  const ref = `INT-T${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
  const { error } = await service().from("shop_orders").insert({
    ref, payment_method: "card", customer_name: "Client Carte Web", phone: phone(), city: "Oujda", zone: "oujda",
    lines: [], subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000, ...over,
  });
  if (error) throw error;
  return ref;
}
const pay = (ref: string, amountC: number, ext: string) =>
  service().rpc("record_shop_cmi_payment", { p_ref: ref, p_amount_c: amountC, p_external_id: ext });
const read = async (ref: string) => {
  const { data, error } = await service().from("shop_orders").select("paid_c, payment_status, status").eq("ref", ref).single();
  if (error) throw error;
  return data;
};
const short = async () => {
  const { data, error } = await service().rpc("shop_cmi_short");
  if (error) throw error;
  return (data as { ref: string }[]).map((r) => r.ref);
};

describe("record_shop_cmi_payment", () => {
  test("the deposit is recorded, moves the order to deposit_paid, and a repeat counts once", async () => {
    const ref = await shopOrder();
    const id = tx();
    expect((await pay(ref, 90000, id)).data).toBe("recorded");
    expect((await pay(ref, 90000, id)).data).toBe("already");
    expect(await read(ref)).toEqual({ paid_c: 90000, payment_status: "deposit_paid", status: "deposit_paid" });
    const { data: ev } = await service().from("integration_events").select("ok, detail").eq("service", "cmi").eq("external_id", id);
    expect(ev).toEqual([{ ok: true, detail: { shop: "1", oid: ref, amount_c: "90000" } }]);
  });

  test("two payments at the same moment both count (the race this fixes)", async () => {
    const ref = await shopOrder();
    const res = await Promise.all([pay(ref, 90000, tx()), pay(ref, 335000, tx())]);
    expect(res.map((r) => r.error)).toEqual([null, null]);
    expect(res.map((r) => r.data)).toEqual(["recorded", "recorded"]);
    expect(await read(ref)).toEqual({ paid_c: 425000, payment_status: "paid", status: "deposit_paid" });
    expect(await short()).not.toContain(ref);
  });

  test("many payments at once never add up past the total", async () => {
    const ref = await shopOrder();
    const res = await Promise.all(Array.from({ length: 6 }, () => pay(ref, 100000, tx())));
    expect(res.filter((r) => r.data === "recorded")).toHaveLength(4);
    expect(res.filter((r) => r.error?.message === "over_left")).toHaveLength(2);
    expect((await read(ref)).paid_c).toBe(400000);
  });

  test("more than what is left is refused, and says what is left", async () => {
    const ref = await shopOrder({ paid_c: 400000, payment_status: "deposit_paid", status: "deposit_paid" });
    expect((await pay(ref, 25100, tx())).error).toMatchObject({ message: "over_left", details: "25000" });
    expect((await read(ref)).paid_c).toBe(400000);
  });

  test("an amount that is not whole dirhams, zero or negative is refused", async () => {
    const ref = await shopOrder();
    for (const c of [90050, 0, -100]) {
      expect((await pay(ref, c, tx())).error).toMatchObject({ message: "bad_amount" });
    }
    expect((await read(ref)).paid_c).toBe(0);
  });

  test("the balance keeps an order in production where it is (status only moves forward)", async () => {
    const ref = await shopOrder({ paid_c: 90000, payment_status: "deposit_paid", status: "in_production" });
    expect((await pay(ref, 335000, tx())).data).toBe("recorded");
    expect(await read(ref)).toEqual({ paid_c: 425000, payment_status: "paid", status: "in_production" });
  });

  test("a payment below the deposit leaves a new order new", async () => {
    const ref = await shopOrder();
    expect((await pay(ref, 50000, tx())).data).toBe("recorded");
    expect(await read(ref)).toEqual({ paid_c: 50000, payment_status: "deposit_paid", status: "new" });
  });

  test("a cancelled order, an unknown order and an empty transaction id take nothing", async () => {
    const ref = await shopOrder({ status: "cancelled" });
    expect((await pay(ref, 90000, tx())).error).toMatchObject({ message: "cancelled" });
    expect((await pay("INT-NOPE00", 90000, tx())).error).toMatchObject({ message: "not_found" });
    expect((await pay(await shopOrder(), 90000, " ")).error).toMatchObject({ message: "bad_external_id" });
  });

  test("only the server can call it", async () => {
    const ref = await shopOrder();
    const { error } = await anon().rpc("record_shop_cmi_payment", { p_ref: ref, p_amount_c: 90000, p_external_id: tx() });
    expect(error).not.toBeNull();
    expect((await anon().rpc("shop_cmi_short")).error).not.toBeNull();
    expect((await read(ref)).paid_c).toBe(0);
  });
});

describe("shop_cmi_short: the hourly check", () => {
  test("finds an order showing less than CMI took, and ignores one paid more by cash", async () => {
    const ref = await shopOrder();
    expect((await pay(ref, 90000, tx())).data).toBe("recorded");
    // a direct database edit that lost the card money (staff can no longer write `paid_c`, CON-52)
    await service().from("shop_orders").update({ paid_c: 0 }).eq("ref", ref);
    expect(await short()).toContain(ref);
    // more than the card money (cash on delivery on top of the deposit): fine
    await service().from("shop_orders").update({ paid_c: 425000 }).eq("ref", ref);
    expect(await short()).not.toContain(ref);
  });
});

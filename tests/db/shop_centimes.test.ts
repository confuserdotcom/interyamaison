// Web orders in centimes, expand step (CON-210, ADR 0022): while the dirham columns still exist,
// a write to either side shows on the other, so the site deployed before this change and the one
// after it read the same money during a deploy or after a rollback.
import { describe, expect, test } from "vitest";
import { service } from "./clients";

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const newRef = () => `INT-C${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
const base = () => ({ ref: newRef(), payment_method: "cod", customer_name: "Client Centimes", phone: phone(), city: "Oujda", zone: "oujda", lines: [] });
const COLS = "subtotal, delivery, total, deposit, paid, subtotal_c, delivery_c, total_c, deposit_c, paid_c, version";

async function insert(row: Record<string, unknown>) {
  return await service().from("shop_orders").insert({ ...base(), ...row } as never).select(COLS).single();
}
async function update(ref: string, row: Record<string, unknown>) {
  return await service().from("shop_orders").update(row as never).eq("ref", ref).select(COLS).single();
}

describe("shop_orders money in both units", () => {
  test("an order written in dirhams (the site before CON-210) gets its centimes", async () => {
    const { data, error } = await insert({ subtotal: 4200, delivery: 50, total: 4250, deposit: 900 });
    expect(error).toBeNull();
    expect(data).toMatchObject({ subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000, paid_c: 0, paid: 0 });
  });

  test("an order written in centimes (the site now) gets its dirhams", async () => {
    const { data, error } = await insert({ subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000 });
    expect(error).toBeNull();
    expect(data).toMatchObject({ subtotal: 4200, delivery: 50, total: 4250, deposit: 900, paid: 0, paid_c: 0 });
  });

  test("both units written, and agreeing, is accepted", async () => {
    const { error } = await insert({ subtotal: 100, subtotal_c: 10000, delivery: 0, delivery_c: 0, total: 100, total_c: 10000 });
    expect(error).toBeNull();
  });

  test("both units written, and disagreeing, is refused", async () => {
    const { error } = await insert({ subtotal: 100, subtotal_c: 10001, delivery_c: 0, total_c: 10000 });
    expect(error).toMatchObject({ message: "money_disagrees", details: "subtotal=100, subtotal_c=10001" });
    const ref = newRef();
    expect((await insert({ ref, subtotal_c: 10000, delivery_c: 0, total_c: 10000 })).error).toBeNull();
    expect((await update(ref, { total: 200, total_c: 30000 })).error).toMatchObject({ message: "money_disagrees" });
  });

  test("an update to either side moves the other, and leaves the rest alone", async () => {
    const ref = newRef();
    expect((await insert({ ref, subtotal_c: 420000, delivery_c: 5000, total_c: 425000, deposit_c: 90000 })).error).toBeNull();
    expect((await update(ref, { paid_c: 90000 })).data).toMatchObject({ paid: 900, paid_c: 90000, total: 4250, deposit_c: 90000 });
    // the site before CON-210 wrote `paid` itself (the old card callback)
    expect((await update(ref, { paid: 4250 })).data).toMatchObject({ paid: 4250, paid_c: 425000 });
    // a write that does not touch money changes no amount
    expect((await update(ref, { staff_note: "rappeler" })).data).toMatchObject({ paid_c: 425000, total_c: 425000, subtotal_c: 420000 });
  });

  test("centimes are refused until the dirham columns are gone (the contract step)", async () => {
    const { error } = await insert({ subtotal_c: 10050, delivery_c: 0, total_c: 10050 });
    expect(error).toMatchObject({ message: "centimes_not_yet", details: "subtotal_c=10050" });
  });

  test("an amount written on neither side is still required", async () => {
    const { error } = await insert({ subtotal_c: 10000, delivery_c: 0 });
    expect(error?.code).toBe("23502");
  });
});

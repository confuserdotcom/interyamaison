// Web orders in centimes, contract step (CON-228, ADR 0022): the dirham columns are gone, and an
// amount with centimes is stored, paid by card or at the counter, and counted to the centime.
import { beforeAll, describe, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { makeUser, service, signedIn } from "./clients";

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const newRef = () => `INT-C${Math.random().toString(36).slice(2, 9).toUpperCase()}`;
const base = () => ({ ref: newRef(), payment_method: "cod", customer_name: "Client Centimes", phone: phone(), city: "Oujda", zone: "oujda", lines: [] });
const COLS = "subtotal_c, delivery_c, total_c, deposit_c, paid_c, payment_status";

let staff: SupabaseClient;
beforeAll(async () => { staff = await signedIn(await makeUser("staff", "Staff Centimes")); });

async function insert(row: Record<string, unknown>) {
  return await service().from("shop_orders").insert({ ...base(), ...row } as never).select(`ref, ${COLS}`).single();
}
const read = async (ref: string) => (await service().from("shop_orders").select(COLS).eq("ref", ref).single()).data;

describe("shop_orders money in centimes only", () => {
  test("the dirham columns are gone", async () => {
    for (const col of ["subtotal", "delivery", "total", "deposit", "paid"]) {
      expect((await service().from("shop_orders").select(col).limit(1)).error?.code, col).toBe("42703");
    }
  });

  test("an amount with centimes is stored exactly; deposit and paid start at 0", async () => {
    const { data, error } = await insert({ subtotal_c: 420050, delivery_c: 4999, total_c: 425049 });
    expect(error).toBeNull();
    expect(data).toMatchObject({ subtotal_c: 420050, delivery_c: 4999, total_c: 425049, deposit_c: 0, paid_c: 0 });
  });

  test("a card payment with centimes is recorded to the centime", async () => {
    const ref = (await insert({ payment_method: "card", subtotal_c: 100050, delivery_c: 0, total_c: 100050, deposit_c: 30015 })).data!.ref;
    const tx = `C228-${Math.random().toString(36).slice(2)}`;
    expect((await service().rpc("record_shop_cmi_payment", { p_ref: ref, p_amount_c: 30015, p_external_id: tx })).data).toBe("recorded");
    expect(await read(ref)).toMatchObject({ paid_c: 30015, payment_status: "deposit_paid" });
    expect((await service().rpc("record_shop_cmi_payment", { p_ref: ref, p_amount_c: 70035, p_external_id: `${tx}b` })).data).toBe("recorded");
    expect(await read(ref)).toMatchObject({ paid_c: 100050, payment_status: "paid" });
  });

  test("a counter payment with centimes is recorded to the centime, and never past the total", async () => {
    const ref = (await insert({ subtotal_c: 20075, delivery_c: 0, total_c: 20075 })).data!.ref;
    const on = new Date().toISOString().slice(0, 10);
    const pay = (c: number) => staff.rpc("record_shop_payment", { p_ref: ref, p_method: "cash", p_amount_c: c, p_on: on, p_note: "test" });
    expect((await pay(20076)).error).toMatchObject({ message: "over_left", details: "20075" });
    expect((await pay(20075)).error).toBeNull();
    expect(await read(ref)).toMatchObject({ paid_c: 20075, payment_status: "paid" });
  });

  test("an amount written nowhere is still required", async () => {
    const { error } = await insert({ subtotal_c: 10000, delivery_c: 0 });
    expect(error?.code).toBe("23502");
  });
});

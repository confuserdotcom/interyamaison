// Promotions admin (CON-80): the cap the owner sets, the history of every change, and the results.
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, makeUser, service, signedIn } from "./clients";

let owner: TestUser;
let manager: TestUser;
let o: SupabaseClient;
let m: SupabaseClient;
let st: SupabaseClient;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const tag = () => Math.random().toString(36).slice(2, 8).toUpperCase();
// as in promotions.test.ts: a test promotion names a product that does not exist, so it never
// discounts a real checkout in the browser tests that run on this database afterwards
const row = (over: Record<string, unknown> = {}) => ({ name: `Admin ${tag()}`, scope: "products", products: ["test-no-such-piece"], kind: "percent", value: 10, ...over });

// The cap is one shared row. These tests set it to 40 % / 300 DH, which is still above every value
// the other promotion tests use, and put the defaults back at the end.
const DEFAULT_CAP = { max_percent: 50, max_amount: 500 };

beforeAll(async () => {
  [owner, manager] = await Promise.all([makeUser("owner", "Owner Promo Cap"), makeUser("manager", "Manager Promo Cap")]);
  const staff = await makeUser("staff", "Staff Promo Cap");
  [o, m, st] = await Promise.all([signedIn(owner), signedIn(manager), signedIn(staff)]);
  ok(await o.from("promotion_limits").update({ max_percent: 40, max_amount: 300 }).eq("id", 1).select("id").single());
});

afterAll(async () => {
  await service().from("promotion_limits").update(DEFAULT_CAP).eq("id", 1);
});

describe("the cap", () => {
  test("the team reads it; only the owner, after the second step, changes it", async () => {
    expect(ok(await st.from("promotion_limits").select("max_percent, max_amount").eq("id", 1).single())).toEqual({ max_percent: 40, max_amount: 300 });
    // a manager may run promotions but not move the cap
    const byManager = await m.from("promotion_limits").update({ max_percent: 90 }).eq("id", 1).select("id");
    expect(byManager.data ?? []).toEqual([]);
    const half = await signedIn(owner, { secondStep: false });
    expect((await half.from("promotion_limits").update({ max_percent: 90 }).eq("id", 1).select("id")).data ?? []).toEqual([]);
    expect(ok(await service().from("promotion_limits").select("max_percent").eq("id", 1).single()).max_percent).toBe(40);
    // the ceiling stays 90 % even for the owner
    expect((await o.from("promotion_limits").update({ max_percent: 95 }).eq("id", 1).select("id")).error).not.toBeNull();
  });

  test("the database refuses a promotion above the cap, whatever the screen sent", async () => {
    for (const r of [row({ value: 45 }), row({ kind: "amount", value: 350 })]) {
      expect((await m.from("promotions").insert(r).select("id")).error).toMatchObject({ message: "promotion_over_cap" });
    }
    expect((await m.from("promotions").insert(row({ value: 40 })).select("id")).error).toBeNull();
    expect((await m.from("promotions").insert(row({ kind: "amount", value: 300 })).select("id")).error).toBeNull();
    // a promotion that is off may be drafted above the cap, but cannot be switched on
    const draft = ok(await m.from("promotions").insert(row({ value: 60, active: false })).select("id").single());
    expect((await m.from("promotions").update({ active: true }).eq("id", draft.id).select("id")).error).toMatchObject({ message: "promotion_over_cap" });
    // raising one that runs above the cap is refused too
    const on = ok(await m.from("promotions").insert(row({ value: 20 })).select("id").single());
    expect((await m.from("promotions").update({ value: 41 }).eq("id", on.id).select("id")).error).toMatchObject({ message: "promotion_over_cap" });
  });

  test("after the owner lowers the cap, a running promotion above it can still be renamed and switched off", async () => {
    const p = ok(await m.from("promotions").insert(row({ value: 35 })).select("id").single());
    ok(await o.from("promotion_limits").update({ max_percent: 30 }).eq("id", 1).select("id").single());
    try {
      expect((await m.from("promotions").update({ name: `Renamed ${tag()}` }).eq("id", p.id).select("id")).error).toBeNull();
      expect(ok(await m.from("promotions").update({ active: false }).eq("id", p.id).select("active").single())).toEqual({ active: false });
    } finally {
      ok(await o.from("promotion_limits").update({ max_percent: 40 }).eq("id", 1).select("id").single());
    }
  });
});

describe("the history", () => {
  test("every create, change and switch is written down, with who did it", async () => {
    const p = ok(await m.from("promotions").insert(row()).select("id").single());
    ok(await m.from("promotions").update({ value: 12 }).eq("id", p.id).select("id").single());
    ok(await m.from("promotions").update({ active: false }).eq("id", p.id).select("id").single());
    const log = ok(await service().from("activity").select("action, actor, after").eq("table_name", "promotions").eq("row_id", p.id).order("id"));
    expect(log.map((l: { action: string }) => l.action)).toEqual(["insert", "update", "update"]);
    expect(log.every((l: { actor: string }) => l.actor === manager.id)).toBe(true);
    expect((log[2] as { after: { active: boolean } }).after.active).toBe(false);
  });
});

describe("results", () => {
  test("orders and money for each promotion, from the copy each order keeps; cancelled orders do not count", async () => {
    const p = ok(await m.from("promotions").insert(row()).select("id, name").single());
    const promo = { id: p.id, name: p.name, code: null, off: 120 };
    const line = (qty: number) => ({ id: "l1", kind: "product", slug: "miroir-arche", title: "Miroir Arche", detail: "60 × 90 cm", qty, unit: 1080, was: 1200, promo, estimate: false, madeToOrder: false, fragile: true });
    const plain = { id: "l2", kind: "product", slug: "neon-salam", title: "Néon Salam", detail: "60 cm", qty: 1, unit: 900, estimate: false, madeToOrder: false, fragile: false };
    const order = (lines: unknown[], status = "new") => ({
      ref: `INT-${tag()}`, payment_method: "cod", customer_name: "Promo Results", phone: "+212600000000",
      city: "Oujda", zone: "oujda", lines, subtotal_c: 0, delivery_c: 0, total_c: 0, lang: "fr", status,
    });
    ok(await service().from("shop_orders").insert([order([line(2), plain]), order([line(1)]), order([line(5)], "cancelled")]).select("id"));
    const all = ok(await m.rpc("promotion_results")) as { promotion_id: string; orders: number; pieces: number; sales_c: number; discount_c: number }[];
    expect(all.find((r) => r.promotion_id === p.id)).toEqual({ promotion_id: p.id, orders: 2, pieces: 3, sales_c: 324000, discount_c: 36000 });
  });

  test("staff and artisans do not read the results", async () => {
    expect((await st.rpc("promotion_results")).error).toMatchObject({ code: "42501" });
  });
});

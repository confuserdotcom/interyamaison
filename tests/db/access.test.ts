// Who reads which money, measured at the database (CON-98).
//
// Purchase prices are for owner, manager and accountant only: `materials.cost_c` and
// `purchase_lines.unit_cost_c` are hidden by column grants and served through material_costs()
// and purchase_costs(). Every receipt also writes the unit price into `stock_moves.cost_c`, which
// staff and artisans can still read today (CON-101). That is pinned below with `test.fails`:
// green while the leak is there, red once it is closed, so the fix must switch it to `test`.

import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, makeUser, signedIn } from "./clients";

let staff: TestUser, artisan: TestUser, boss: TestUser;
let s: SupabaseClient, a: SupabaseClient, m: SupabaseClient;
let material: string;

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};

beforeAll(async () => {
  [staff, artisan, boss] = await Promise.all([makeUser("staff", "Staff Accès"), makeUser("artisan", "Artisan Accès"), makeUser("manager", "Gérante Accès")]);
  [s, a, m] = await Promise.all([signedIn(staff), signedIn(artisan, { secondStep: false }), signedIn(boss)]);
  const tag = `acc${Math.random().toString(36).slice(2, 10)}`;
  material = ok(await m.rpc("save_material", { p_id: null, p_version: 0, p: { name: "Miroir 4 mm", kind: "glass", variant: tag, unit: "m2" } })) as string;
  const v = ok(await m.from("material_list").select("version").eq("id", material).single()).version as number;
  // a receipt at 25,00 DH: the price lands in stock_moves.cost_c
  ok(await m.rpc("move_stock", { p_material: material, p_version: v, p_kind: "receive", p_qty: 50, p_cost: 2500, p_reason: "Facture 42" }));
});

describe("purchase prices stay with owner, manager and accountant", () => {
  test("the manager sees the receipt's cost (the fixture is real)", async () => {
    expect(ok(await m.rpc("material_costs")).find((x: { id: string }) => x.id === material)).toEqual({ id: material, cost_c: 2500 });
  });

  test("staff and artisans see the stock move itself, without asking for the cost", async () => {
    for (const c of [s, a]) {
      const rows = ok(await c.from("stock_moves").select("kind, qty").eq("material_id", material));
      expect(rows).toEqual([{ kind: "receive", qty: 50 }]);
    }
  });

  test.fails("CON-101: staff cannot read the purchase price through stock_moves.cost_c", async () => {
    const { error } = await s.from("stock_moves").select("cost_c").eq("material_id", material);
    expect(error).toBeTruthy();
  });

  test.fails("CON-101: the artisan cannot read the purchase price through stock_moves.cost_c", async () => {
    const { error } = await a.from("stock_moves").select("cost_c").eq("material_id", material);
    expect(error).toBeTruthy();
  });
});

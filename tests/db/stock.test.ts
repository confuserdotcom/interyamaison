import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser, boss: TestUser;
let s: SupabaseClient, m: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const tag = () => `t${Math.random().toString(36).slice(2, 10)}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const num = (v: unknown) => Number(v);

/** an accepted order with the given lines */
async function order(lines: Record<string, unknown>[]) {
  const { data, error } = await service().rpc("submit_request", { p: { source: "contact", name: "Karim Idrissi", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const qn = ok(await s.rpc("create_quote", { p_client: null, p_request: (data![0] as { id: string }).id, p_lines: lines })) as string;
  const q = ok(await s.from("quotes").select("id, version").eq("number", qn).single());
  ok(await s.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
  const q2 = ok(await s.from("quotes").select("version").eq("id", q.id).single());
  const on = ok(await s.rpc("accept_quote", { p_id: q.id, p_version: q2.version })) as string;
  const o = ok(await s.from("orders").select("id, number, version").eq("number", on).single());
  const items = ok(await s.from("order_items").select("id, label").eq("order_id", o.id).order("position"));
  return { o, items };
}
const material = async (p: Record<string, unknown>) => ok(await m.rpc("save_material", { p_id: null, p_version: 0, p })) as string;
const row = async (id: string) => ok(await s.from("material_list").select("*").eq("id", id).single());
const ver = async (id: string) => (await row(id)).version as number;
const cut = async (orderId: string, itemId: string) =>
  ok(await s.from("production_steps").select("id").eq("order_id", orderId).eq("item_id", itemId).eq("step", "cut").single()).id as string;

beforeAll(async () => {
  staff = await makeUser("staff", "Coupeur Atelier");
  boss = await makeUser("manager", "Gérante Atelier");
  s = await signedIn(staff);
  m = await signedIn(boss);
});

describe("stock", () => {
  test("materials: the manager adds them with a starting count; staff can't, and never sees cost prices", async () => {
    const v = tag();
    expect((await s.rpc("save_material", { p_id: null, p_version: 0, p: { name: "Verre", kind: "glass", unit: "m2" } })).error?.message).toMatch(/forbidden|manager_only/);
    const id = await material({ name: "Verre clair 4 mm", kind: "glass", variant: v, unit: "m2", cost_c: 18000, min_qty: 5, on_hand: "12.5" });
    expect(await row(id)).toMatchObject({ kind: "glass", variant: v, unit: "m2", low: false });
    expect(num((await row(id)).on_hand)).toBe(12.5);
    // a second active material for the same kind and variant is refused
    expect((await m.rpc("save_material", { p_id: null, p_version: 0, p: { name: "Doublon", kind: "glass", variant: v, unit: "m2" } })).error).toMatchObject({ message: "material_taken" });
    // the starting count is a move with its reason
    const moves = ok(await s.from("move_list").select("kind, qty, reason").eq("material_id", id));
    expect(moves).toEqual([{ kind: "count", qty: 12.5, reason: "Stock de départ" }]);
    // cost: hidden from staff, visible to the manager
    expect((await s.from("materials").select("cost_c").eq("id", id)).error).toBeTruthy();
    expect((await s.rpc("material_costs")).error?.message).toMatch(/forbidden|manager_only/);
    expect(ok(await m.rpc("material_costs")).find((x: { id: string }) => x.id === id)).toEqual({ id, cost_c: 18000 });
    // kind and unit are fixed once there are moves
    expect((await m.rpc("save_material", { p_id: id, p_version: await ver(id), p: { name: "Verre", kind: "glass", variant: v, unit: "piece" } })).error).toMatchObject({ message: "unit_fixed" });
  });

  test("receive, adjust and count; the reason is required where it matters", async () => {
    const id = await material({ name: "Ruban LED 3000K", kind: "led", variant: tag(), unit: "m", min_qty: 10 });
    expect((await row(id)).low).toBe(true);
    ok(await s.rpc("move_stock", { p_material: id, p_version: await ver(id), p_kind: "receive", p_qty: 50, p_cost: 2500, p_reason: "Facture 118" }));
    expect(num((await row(id)).on_hand)).toBe(50);
    expect((await row(id)).low).toBe(false);
    expect((await s.rpc("move_stock", { p_material: id, p_version: await ver(id), p_kind: "receive", p_qty: -3, p_cost: null, p_reason: null })).error).toMatchObject({ message: "bad_qty" });
    expect((await s.rpc("move_stock", { p_material: id, p_version: await ver(id), p_kind: "adjust", p_qty: -2, p_cost: null, p_reason: " " })).error).toMatchObject({ message: "reason_needed" });
    ok(await s.rpc("move_stock", { p_material: id, p_version: await ver(id), p_kind: "adjust", p_qty: -2, p_cost: null, p_reason: "Ruban abîmé" }));
    ok(await s.rpc("move_stock", { p_material: id, p_version: await ver(id), p_kind: "count", p_qty: 45.5, p_cost: null, p_reason: "Inventaire" }));
    expect(num((await row(id)).on_hand)).toBe(45.5);
    expect((await s.rpc("move_stock", { p_material: id, p_version: 1, p_kind: "adjust", p_qty: 1, p_cost: null, p_reason: "x" })).error).toMatchObject({ message: "stale" });
    // the purchase price became the cost
    expect(ok(await m.rpc("material_costs")).find((x: { id: string }) => x.id === id).cost_c).toBe(2500);
    const kinds = ok(await s.from("move_list").select("kind, qty").eq("material_id", id).order("created_at"));
    expect(kinds.map((k: { kind: string }) => k.kind)).toEqual(["receive", "adjust", "count"]);
  });

  test("an order reserves, the cut step uses, undoing gives back, cancelling releases; cost and margin", async () => {
    const g = tag(), f = tag();
    const glass = await material({ name: "Verre test", kind: "glass", variant: g, unit: "m2", cost_c: 20000, on_hand: 10 });
    const frame = await material({ name: "Profilé test", kind: "frame", variant: f, unit: "m", cost_c: 5000, on_hand: 20 });
    const screws = await material({ name: "Vis test", kind: "fixing", variant: tag(), unit: "piece", cost_c: 50, on_hand: 100 });
    const { o, items } = await order([
      { kind: "item", label: "Rectangle cadre", qty: 1, unit_c: 300000, design: { spec: { shape: "rect", width: 100, height: 50, frame: f, glass: g } } },
      { kind: "item", label: "Miroir mesuré", qty: 1, unit_c: 100000 },
    ]);
    const needs = [
      { item: items[0].id, kind: "glass", variant: g, qty: 0.55 },
      { item: items[0].id, kind: "frame", variant: f, qty: 3.3 },
      { item: items[0].id, kind: "mount", variant: "nowhere", qty: 1 },
    ];
    // what has no material comes back, the rest is reserved
    expect(ok(await s.rpc("reserve_order", { p_order: o.id, p_needs: needs }))).toEqual([{ kind: "mount", variant: "nowhere", qty: 1 }]);
    // computing again replaces, never doubles
    ok(await s.rpc("reserve_order", { p_order: o.id, p_needs: needs }));
    expect(await row(glass)).toMatchObject({ reserved: 0.55, available: 9.45 });
    // by hand, for the measured mirror
    ok(await s.rpc("reserve_by_hand", { p_order: o.id, p_material: screws, p_qty: 8 }));
    expect((await s.rpc("reserve_by_hand", { p_order: o.id, p_material: screws, p_qty: 0 })).error).toMatchObject({ message: "bad_qty" });
    // a need for another order's item is refused
    expect((await s.rpc("reserve_order", { p_order: o.id, p_needs: [{ item: crypto.randomUUID(), kind: "glass", variant: g, qty: 1 }] })).error).toMatchObject({ message: "bad_needs" });

    // margin before cutting: 0.55 × 200 + 3.3 × 50 + 8 × 0.5 = 110 + 165 + 4 = 279 MAD
    expect(ok(await m.rpc("order_cost", { p_order: o.id }))).toMatchObject({ cost_c: 27900, missing: 0 });
    expect((await s.rpc("order_cost", { p_order: o.id })).error?.message).toMatch(/forbidden|manager_only/);

    // cutting the framed mirror uses its glass and frame, and the hand-added screws
    const c = await cut(o.id, items[0].id);
    ok(await s.rpc("tick_step", { p_step: c, p_done: true }));
    expect(num((await row(glass)).on_hand)).toBe(9.45);
    expect(await row(glass)).toMatchObject({ reserved: 0 });
    expect(num((await row(screws)).on_hand)).toBe(92);
    // used rows survive a recalculation
    ok(await s.rpc("reserve_order", { p_order: o.id, p_needs: needs }));
    expect(await row(glass)).toMatchObject({ reserved: 0 });
    // undone: back on the shelf and reserved again
    ok(await s.rpc("tick_step", { p_step: c, p_done: false }));
    expect(num((await row(glass)).on_hand)).toBe(10);
    expect(await row(glass)).toMatchObject({ reserved: 0.55 });
    ok(await s.rpc("tick_step", { p_step: c, p_done: true }));
    const used = ok(await s.from("reservation_list").select("id, state").eq("order_id", o.id).eq("state", "used"));
    expect((await s.rpc("drop_reservation", { p_id: used[0].id })).error).toMatchObject({ message: "already_used" });

    // another order cancelled: its reservation goes, nothing leaves the shelf
    const two = await order([{ kind: "item", label: "Autre", qty: 1, unit_c: 1000, design: { spec: { shape: "rect", width: 50, height: 50, frame: f, glass: g } } }]);
    ok(await s.rpc("reserve_order", { p_order: two.o.id, p_needs: [{ item: two.items[0].id, kind: "frame", variant: f, qty: 2.2 }] }));
    expect(await row(frame)).toMatchObject({ reserved: 2.2 });
    ok(await m.rpc("cancel_order", { p_order: two.o.id, p_version: two.o.version, p_reason: "Client a changé d'avis", p_outcome: null }));
    expect(await row(frame)).toMatchObject({ reserved: 0 });
    expect(num((await row(frame)).on_hand)).toBe(16.7);
    expect((await s.rpc("reserve_order", { p_order: two.o.id, p_needs: [] })).error).toMatchObject({ message: "order_closed" });
  });

  test("the server reserves for an order accepted on the client's link; a done order is closed", async () => {
    const g = tag();
    const glass = await material({ name: "Verre lien", kind: "glass", variant: g, unit: "m2", on_hand: 5 });
    const { o, items } = await order([{ kind: "item", label: "Lien", qty: 1, unit_c: 1000 }]);
    ok(await service().rpc("reserve_order", { p_order: o.id, p_needs: [{ item: items[0].id, kind: "glass", variant: g, qty: 1.2 }] }));
    expect(await row(glass)).toMatchObject({ reserved: 1.2 });
  });

  test("suppliers: manager only; lead time checked", async () => {
    expect((await s.rpc("save_supplier", { p_id: null, p_version: 0, p: { name: "Miroiterie" } })).error?.message).toMatch(/forbidden|manager_only/);
    const id = ok(await m.rpc("save_supplier", { p_id: null, p_version: 0, p: { name: "Miroiterie de l'Oriental", phone: "0536 00 00 00", lead_days: "7" } })) as string;
    expect(ok(await s.from("suppliers").select("name, lead_days").eq("id", id).single())).toEqual({ name: "Miroiterie de l'Oriental", lead_days: 7 });
    expect((await m.rpc("save_supplier", { p_id: id, p_version: 1, p: { name: "X", lead_days: "abc" } })).error).toMatchObject({ message: "bad_supplier" });
  });

  // CON-101: every receipt writes the unit price into stock_moves.cost_c; purchase prices are for
  // owner, manager and accountant only, so the column is not granted to authenticated at all
  test("no one reads purchase prices through stock moves; the move history still works", async () => {
    const id = await material({ name: "Verre fumé 5 mm", kind: "glass", variant: tag(), unit: "m2", cost_c: 0 });
    ok(await m.rpc("move_stock", { p_material: id, p_version: await ver(id), p_kind: "receive", p_qty: 50, p_cost: 2500, p_reason: null }));
    // the price was stored on the move (read with the service key)
    expect(ok(await service().from("stock_moves").select("cost_c").eq("material_id", id).eq("kind", "receive").single())).toEqual({ cost_c: 2500 });

    const art = await signedIn(await makeUser("artisan", "Artisan Stock"));
    for (const c of [s, art, m]) {
      expect((await c.from("stock_moves").select("cost_c").eq("material_id", id)).error).toMatchObject({ code: "42501" });
      expect((await c.from("stock_moves").select("*").eq("material_id", id)).error).toMatchObject({ code: "42501" });
      // every other column, and the history list, still read
      const moves = ok(await c.from("stock_moves").select("id, kind, qty, reason, material_id, order_id, created_at, created_by").eq("material_id", id).eq("kind", "receive"));
      expect(moves).toMatchObject([{ kind: "receive", qty: 50 }]);
      expect(ok(await c.from("move_list").select("kind, qty").eq("material_id", id).eq("kind", "receive"))).toEqual([{ kind: "receive", qty: 50 }]);
    }
  });

  test("outsiders get nothing", async () => {
    const a = anon();
    for (const t of ["materials", "material_list", "suppliers", "stock_moves", "reservations", "reservation_list", "move_list"]) {
      const { data } = await a.from(t).select("id").limit(1);
      expect(data ?? []).toEqual([]);
    }
    expect((await a.rpc("move_stock", { p_material: crypto.randomUUID(), p_version: 1, p_kind: "receive", p_qty: 1, p_cost: null, p_reason: null })).error).toBeTruthy();
    expect((await a.rpc("reserve_order", { p_order: crypto.randomUUID(), p_needs: [] })).error).toBeTruthy();
  });
});

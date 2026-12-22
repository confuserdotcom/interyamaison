import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

const stage = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/track/send", () => ({ sendStageUpdate: stage }));

const { execute, previewOf } = await import("../execute");
const { moveDelivery, saveDelivery } = await import("./deliveries");
const { advanceOrders } = await import("../production/advance");

const ID = "55555555-5555-4555-8555-555555555555";
const OTHER = "66666666-6666-4666-8666-666666666666";
const N = "C-2026-0100";
const rpc = (f: ReturnType<typeof fakeCtx>, fn: string) => f.queries.find((q) => q.table === `rpc:${fn}`)?.calls[0][1][0];
beforeEach(() => stage.mockClear());

describe("deliveries.save", () => {
  it("plans one with only what matters, and tells the client nothing", async () => {
    const f = fakeCtx({ answers: [{ data: ID }] });
    expect(await execute(saveDelivery, { order: OTHER, number: N, mode: "van", plannedOn: "2026-12-24", slot: "morning" }, f.ctx)).toEqual({ ok: true, value: { id: ID, created: true } });
    expect(rpc(f, "save_delivery")).toMatchObject({ p_id: null, p_order: OTHER, p: { planned_on: "2026-12-24", slot: "morning", items: [] } });
    expect(f.deferred).toHaveLength(0);
  });

  it("refuses a change with a field of its mode left out: it would be wiped", async () => {
    const van = { id: ID, version: 2, mode: "van", plannedOn: "", slot: "", address: "", city: "", driver: "", install: false, note: "", items: [OTHER] };
    expect(await execute(saveDelivery, van, fakeCtx({ answers: [{ data: ID }] }).ctx)).toMatchObject({ ok: true, value: { created: false } });
    for (const k of ["version", "address", "note", "items"]) {
      const f = fakeCtx();
      expect(await execute(saveDelivery, { ...van, [k]: undefined }, f.ctx), k).toMatchObject({ malformed: ["id: custom"] });
      expect(f.queries).toHaveLength(0);
    }
  });

  it("needs an order or a delivery, one of the two, and passes on what the form check says", async () => {
    expect(await execute(saveDelivery, { mode: "van" }, fakeCtx().ctx)).toHaveProperty("malformed");
    expect(await execute(saveDelivery, { order: OTHER, mode: "courier" }, fakeCtx().ctx)).toMatchObject({ invalid: "Écrivez le nom du coursier (Amana, CTM…)." });
    expect(await execute(saveDelivery, { order: OTHER, mode: "courier", courier: "Amana", cod: "900" }, fakeCtx({ answers: [{ error: { message: "over_left", details: "50000" } }] }).ctx)).toMatchObject({ invalid: expect.stringContaining("{amount}"), vars: { amount: expect.any(String) } });
  });
});

describe("deliveries.move", () => {
  it("tells the client of the order's new stage after the answer, and only when it moved", async () => {
    const f = fakeCtx({ answers: [{ data: { number: N, from: "ready", to: "out_for_delivery" } }] });
    expect(await execute(moveDelivery, { id: ID, to: "out" }, f.ctx)).toEqual({ ok: true, value: { number: N, moved: "out_for_delivery" } });
    expect(stage).not.toHaveBeenCalled();
    await f.later();
    expect(stage).toHaveBeenCalledWith(N, "out_for_delivery");
    const same = fakeCtx({ answers: [{ data: { number: N, from: "ready", to: "ready" } }] });
    expect(await execute(moveDelivery, { id: ID, to: "cancelled" }, same.ctx)).toMatchObject({ value: { moved: null } });
    expect(same.deferred).toHaveLength(0);
  });

  it("keeps a signature only for an arrival", async () => {
    const signature = { by: " Salma ", path: "orders/x/y.png" };
    const sent = async (to: string) => { const f = fakeCtx({ answers: [{ data: { number: N, from: "a", to: "a" } }] }); await execute(moveDelivery, { id: ID, to, signature }, f.ctx); return rpc(f, "delivery_step"); };
    expect(await sent("delivered")).toMatchObject({ p_signed_by: "Salma", p_signature: "orders/x/y.png" });
    expect(await sent("cancelled")).toMatchObject({ p_signed_by: null, p_signature: null });
  });

  it("previews the money a courier will hold, and refuses what the database would", async () => {
    const seen = (d: object, to = "delivered") => previewOf(moveDelivery, { id: ID, to }, fakeCtx({ answers: [{ data: { status: "out", mode: "courier", cod_c: 90000, orders: { number: N, status: "out_for_delivery" }, ...d } }] }).ctx);
    expect(await seen({})).toMatchObject({ ok: true, value: { order: N, orderMayMove: true, heldByCourier: 90000 } });
    expect(await seen({ status: "delivered" })).toHaveProperty("invalid");
    expect(await seen({}, "out")).toHaveProperty("invalid");
    expect(await seen({ orders: { number: N, status: "on_hold" } })).toHaveProperty("invalid");
    expect(await seen({ status: "planned", orders: { number: N, status: "ready" } }, "cancelled")).toMatchObject({ value: { orderMayMove: false } });
  });
});

describe("production.advance", () => {
  const order = { id: ID, number: N, status: "confirmed", due_on: null, version: 2, client_id: OTHER, updated_by: null };

  it("moves each card one column, and names the ones it could not", async () => {
    const f = fakeCtx({ answers: [{ data: order }, { data: [{ id: ID }] }, { data: { ...order, id: OTHER, version: 9 } }, { data: { updated_by: ID } }, { data: { full_name: "Yasmine" } }] });
    const o = await execute(advanceOrders, { cards: [{ id: ID, version: 2, from: "confirmed" }, { id: OTHER, version: 2, from: "confirmed" }, { id: OTHER, version: 2, from: "ready" }] }, f.ctx);
    expect(o).toMatchObject({ ok: true, value: { moved: 1, failed: [{ id: OTHER, vars: { who: "Yasmine" } }, { id: OTHER, error: "Cette carte n'a pas d'étape suivante." }] } });
    await f.later();
    expect(stage.mock.calls).toEqual([[N, "in_production"]]);
  });

  it("refuses an empty selection, too many cards, and a role that cannot sell", async () => {
    const card = { id: ID, version: 2, from: "confirmed" };
    expect(await execute(advanceOrders, { cards: [] }, fakeCtx().ctx)).toHaveProperty("malformed");
    expect(await execute(advanceOrders, { cards: Array(51).fill(card) }, fakeCtx().ctx)).toHaveProperty("malformed");
    expect(await execute(advanceOrders, { cards: [card] }, fakeCtx({ role: "artisan" }).ctx)).toEqual({ ok: false, refused: "denied" });
  });
});

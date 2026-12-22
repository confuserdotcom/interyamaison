import { describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";

vi.mock("@/lib/track/send", () => ({ sendStageUpdate: vi.fn() }));

const { execute } = await import("../execute");
const { countStock, moveStock, saveMaterial } = await import("./materials");
const { saveSupplier } = await import("./suppliers");
const { dropReservation, recalcOrder, reserveByHand } = await import("./reservations");
const { cancelPurchase, receivePurchase, savePurchase, sendPurchase } = await import("../purchases/purchases");

const ID = "55555555-5555-4555-8555-555555555555";
const OTHER = "66666666-6666-4666-8666-666666666666";
const ORDER = "C-2026-0100", BC = "BC-2026-0001";
const sentTo = (f: ReturnType<typeof fakeCtx>, fn: string) => f.queries.find((q) => q.table === `rpc:${fn}`)?.calls[0][1][0];
const material = { name: "Verre clair 4 mm", kind: "glass", variant: "clear", unit: "m2", cost: "180,50", min: "2,5", supplier: "", note: "", active: true };

describe("stock.save_material", () => {
  it("adds one with what is on the shelf, amounts read as a person writes them", async () => {
    const f = fakeCtx({ answers: [{ data: ID }] });
    expect(await execute(saveMaterial, { ...material, onHand: "12" }, f.ctx)).toEqual({ ok: true, value: { id: ID, created: true } });
    expect(sentTo(f, "save_material")).toMatchObject({ p_id: null, p: { cost_c: 18050, min_qty: 2.5, on_hand: 12 } });
    expect(f.refreshed).toContain("path:/admin/stock:layout");
  });

  it("never moves stock on a change, and keeps the version read", async () => {
    const f = fakeCtx({ answers: [{ data: ID }] });
    expect(await execute(saveMaterial, { ...material, id: ID, version: 4, onHand: "99" }, f.ctx)).toMatchObject({ ok: true, value: { created: false } });
    const sent = sentTo(f, "save_material") as { p_version: number; p: object };
    expect(sent.p_version).toBe(4);
    expect(sent.p).not.toHaveProperty("on_hand");
  });

  it("refuses a change with a field left out: it would be wiped", async () => {
    const f = fakeCtx();
    const { note: _note, ...rest } = material;
    expect(await execute(saveMaterial, { ...rest, id: ID, version: 4 }, f.ctx)).toMatchObject({ malformed: ["note: invalid_type"] });
    expect(await execute(saveMaterial, { ...material, id: ID }, f.ctx)).toMatchObject({ malformed: ["version: custom"] });
    expect(f.queries).toHaveLength(0);
  });

  it("names each wrong field; someone else's change is a conflict; an unknown error can be retried", async () => {
    expect(await execute(saveMaterial, { ...material, name: "", cost: "cher" }, fakeCtx().ctx)).toMatchObject({ ok: false, fields: { name: expect.any(String), cost: expect.any(String) } });
    expect(await execute(saveMaterial, { ...material, id: ID, version: 1 }, fakeCtx({ answers: [{ error: { message: "stale" } }] }).ctx)).toHaveProperty("conflict");
    expect(await execute(saveMaterial, material, fakeCtx({ answers: [{ error: { message: "material_taken" } }] }).ctx)).toHaveProperty("invalid");
    expect(await execute(saveMaterial, material, fakeCtx({ answers: [{ error: { message: "connection lost" } }] }).ctx)).toHaveProperty("failed");
  });

  it("is the manager's: an artisan is refused before anything is read", async () => {
    const f = fakeCtx({ role: "artisan" });
    expect(await execute(saveMaterial, material, f.ctx)).toEqual({ ok: false, refused: "denied" });
    expect(f.queries).toHaveLength(0);
  });
});

describe("stock.move and stock.count", () => {
  it("corrects by a signed difference, with a reason", async () => {
    const f = fakeCtx({ answers: [{ data: 5 }] });
    expect(await execute(moveStock, { id: ID, version: 4, kind: "adjust", qty: "-2", reason: "Cassé" }, f.ctx)).toMatchObject({ ok: true });
    expect(sentTo(f, "move_stock")).toMatchObject({ p_qty: -2, p_reason: "Cassé", p_cost: null });
  });

  it("needs a quantity, and a reason except to receive", async () => {
    const run = (x: object) => execute(moveStock, { id: ID, version: 4, kind: "receive", qty: "10", ...x }, fakeCtx({ answers: [{ data: 5 }] }).ctx);
    expect(await run({})).toMatchObject({ ok: true });
    expect(await run({ qty: "0" })).toHaveProperty("invalid");
    expect(await run({ qty: "-1" })).toHaveProperty("invalid");
    expect(await run({ cost: "cher" })).toHaveProperty("invalid");
    expect(await run({ kind: "count", qty: "0" })).toMatchObject({ invalid: "Écrivez la raison : elle reste dans l'historique." });
    expect(await run({ kind: "burn" })).toHaveProperty("malformed");
  });

  it("counts the lines filled in, and answers what changed with the old quantity", async () => {
    const diff = { material: ID, name: "Verre", unit: "m2", was: 3, now: 2, diff: -1 };
    const f = fakeCtx({ answers: [{ data: [diff] }] });
    expect(await execute(countStock, { counts: [{ material: ID, qty: "2" }, { material: OTHER, qty: " " }], reason: "Inventaire" }, f.ctx)).toEqual({ ok: true, value: { diffs: [diff], counted: 1 } });
    expect(sentTo(f, "count_stock")).toMatchObject({ p_counts: [{ material: ID, qty: 2 }] });
    for (const bad of [{ counts: [{ material: ID, qty: "x" }], reason: "r" }, { counts: [], reason: "r" }, { counts: [{ material: ID, qty: "2" }], reason: " " }])
      expect(await execute(countStock, bad, fakeCtx().ctx)).toHaveProperty("invalid");
  });
});

describe("stock.save_supplier", () => {
  const s = { name: " Miroiterie ", phone: "", email: "", lead: "7", note: "", active: true };
  it("saves it trimmed, archives when active is false, and checks the delay", async () => {
    const f = fakeCtx({ answers: [{ data: ID }] });
    expect(await execute(saveSupplier, { ...s, id: ID, version: 2, active: false }, f.ctx)).toEqual({ ok: true, value: { created: false } });
    expect(sentTo(f, "save_supplier")).toMatchObject({ p_version: 2, p: { name: "Miroiterie", lead_days: "7", active: false } });
    for (const bad of [{ name: " " }, { lead: "bientôt" }, { phone: "0".repeat(41) }]) expect(await execute(saveSupplier, { ...s, ...bad }, fakeCtx().ctx)).toHaveProperty("invalid");
  });
});

describe("an order's materials", () => {
  it("works them out again and says what the stock does not have", async () => {
    const miss = { kind: "glass", variant: "smoked", qty: 1 };
    const f = fakeCtx({ answers: [{ data: { id: ID } }, { data: [] }, { data: [miss] }] });
    expect(await execute(recalcOrder, { number: ORDER }, f.ctx)).toEqual({ ok: true, value: { missing: [miss] } });
    expect(f.refreshed).toContain(`path:/admin/orders/${ORDER}`);
    expect(await execute(recalcOrder, { number: ORDER }, fakeCtx({ answers: [{ data: null }] }).ctx)).toHaveProperty("invalid");
  });

  it("reserves by hand and removes what is not cut", async () => {
    const f = fakeCtx({ answers: [{ data: { id: OTHER } }, {}] });
    expect(await execute(reserveByHand, { number: ORDER, material: ID, qty: "0,5" }, f.ctx)).toMatchObject({ ok: true });
    expect(sentTo(f, "reserve_by_hand")).toEqual({ p_order: OTHER, p_material: ID, p_qty: 0.5 });
    expect(await execute(reserveByHand, { number: ORDER, material: ID, qty: "0" }, fakeCtx().ctx)).toHaveProperty("invalid");
    expect(await execute(dropReservation, { number: ORDER, id: ID }, fakeCtx({ answers: [{}] }).ctx)).toMatchObject({ ok: true });
    expect(await execute(dropReservation, { number: ORDER, id: ID }, fakeCtx({ answers: [{ error: { message: "already_used" } }] }).ctx)).toMatchObject({ invalid: "Ce matériau est déjà découpé : il ne se retire plus." });
  });
});

describe("purchases", () => {
  const p = { supplier: ID, expected: "2026-12-30", note: "", lines: [{ material: OTHER, qty: "2,5", cost: "180" }] };

  it("prepares a draft with its lines in centimes", async () => {
    const f = fakeCtx({ answers: [{ data: BC }] });
    expect(await execute(savePurchase, p, f.ctx)).toEqual({ ok: true, value: { number: BC, created: true } });
    expect(sentTo(f, "save_purchase")).toMatchObject({ p: { lines: [{ material: OTHER, qty: 2.5, cost_c: 18000 }] } });
  });

  it("names the wrong line, and refuses no supplier, a bad date and a sent order", async () => {
    expect(await execute(savePurchase, { ...p, lines: [p.lines[0], { material: ID, qty: "x", cost: "" }] }, fakeCtx().ctx)).toMatchObject({ fields: { "lines.1": expect.any(String) } });
    expect(await execute(savePurchase, { ...p, supplier: "" }, fakeCtx().ctx)).toMatchObject({ invalid: "Choisissez le fournisseur." });
    expect(await execute(savePurchase, { ...p, expected: "demain" }, fakeCtx().ctx)).toHaveProperty("invalid");
    expect(await execute(savePurchase, { ...p, id: ID, version: 1 }, fakeCtx({ answers: [{ error: { message: "not_draft" } }] }).ctx)).toHaveProperty("invalid");
  });

  it("marks as sent and cancels at the version read; what cannot be taken back waits for a tap", async () => {
    for (const [cmd, fn] of [[sendPurchase, "send_purchase"], [cancelPurchase, "cancel_purchase"]] as const) {
      const f = fakeCtx({ answers: [{ data: { id: ID, version: 3 } }, {}] });
      expect(await execute(cmd, { number: BC }, f.ctx)).toEqual({ ok: true, value: { number: BC } });
      expect(sentTo(f, fn)).toEqual({ p_id: ID, p_version: 3 });
      expect(await execute(cmd, { number: BC }, fakeCtx({ answers: [{ data: null }] }).ctx)).toHaveProperty("invalid");
      expect(await execute(cmd, { number: "42" }, fakeCtx().ctx)).toHaveProperty("malformed");
    }
    expect([sendPurchase, cancelPurchase, receivePurchase].map((c) => c.rung)).toEqual(["tap", "tap", "tap"]);
  });

  it("receives the lines filled in, in part or whole", async () => {
    const f = fakeCtx({ answers: [{ data: { id: ID, version: 3 } }, { data: "partial" }] });
    expect(await execute(receivePurchase, { number: BC, lines: [{ line: OTHER, qty: "1" }, { line: ID, qty: "" }] }, f.ctx)).toEqual({ ok: true, value: { number: BC, status: "partial" } });
    expect(sentTo(f, "receive_purchase")).toMatchObject({ p_lines: [{ line: OTHER, qty: 1 }] });
    expect(await execute(receivePurchase, { number: BC, lines: [{ line: ID, qty: "0" }] }, fakeCtx().ctx)).toMatchObject({ invalid: "Écrivez au moins une quantité reçue." });
  });
});

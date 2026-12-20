import { describe, expect, it, vi } from "vitest";
import { fakeCtx, methods } from "@/tests/commands/fakeCtx";
import type { PromoForm } from "@/lib/shop/promoAdmin";
import { execute } from "../execute";
import { previewPromotion } from "./previewPromotion";
import { savePromotion } from "./savePromotion";
import { setPromotionActive } from "./setPromotionActive";
import { setPromotionCap } from "./setPromotionCap";
import { promoSay } from "./words";

vi.mock("@/lib/shop/data", () => ({ getProducts: async () => [] }));

const ID = "33333333-3333-4333-8333-333333333333";
const form: PromoForm = { name: "Soldes d'hiver", scope: "all", categories: [], products: [], kind: "percent", value: "15", startsAt: "2026-12-21T09:00", endsAt: "", code: "" };

describe("promotions.preview", () => {
  it("previews with the live rates and changes nothing", async () => {
    const f = fakeCtx({ answers: [{ data: { data: {} } }] });
    const o = await execute(previewPromotion, form, f.ctx);
    expect(o).toMatchObject({ ok: true, value: { rows: [], maxPercent: 15 } });
    expect(f.refreshed).toEqual([]);
  });

  it("names each wrong field", async () => {
    const o = await execute(previewPromotion, { ...form, name: "x", value: "95" }, fakeCtx().ctx);
    expect(o).toMatchObject({ ok: false, fields: { name: expect.any(String), value: "Un pourcentage de 1 à 90." } });
  });
});

describe("promotions.save", () => {
  it("creates a promotion switched on, and refreshes the shop", async () => {
    const f = fakeCtx({ answers: [{ data: { id: ID, version: 1 } }] });
    expect(await execute(savePromotion, { form, target: null }, f.ctx)).toEqual({ ok: true, value: { id: ID, version: 1 } });
    expect(f.queries[0].calls[0][0]).toBe("insert");
    expect(f.queries[0].calls[0][1][0]).toMatchObject({ name: "Soldes d'hiver", value: 15, active: true });
    expect(f.refreshed).toEqual(["tag:shop", "path:/admin/boutique/promotions"]);
  });

  it("changes one only at the version the page was opened on", async () => {
    const f = fakeCtx({ answers: [{ data: [] }] });
    expect(await execute(savePromotion, { form, target: { id: ID, version: 3 } }, f.ctx)).toMatchObject({ ok: false, conflict: expect.stringContaining("a changé") });
    expect(methods(f.queries[0])).toEqual(["update", "eq", "eq", "select"]);
    expect(f.refreshed).toEqual([]);
  });

  it("says the owner's cap, with its value, when the database refuses the discount", async () => {
    const f = fakeCtx({ answers: [{ error: { message: "promotion_over_cap", code: "P0001", details: "30 %" } as never }] });
    const o = await execute(savePromotion, { form, target: null }, f.ctx);
    expect(o).toMatchObject({ ok: false, vars: { cap: "30 %" } });
    if (!o.ok && "invalid" in o) {
      expect(promoSay("fr", o.invalid, o.vars)).toContain("plafond fixé par le propriétaire (30 %)");
      expect(promoSay("en", o.invalid, o.vars)).toContain("cap the owner set (30 %)");
    }
  });

  it("does not write a form with a wrong field", async () => {
    const f = fakeCtx();
    expect(await execute(savePromotion, { form: { ...form, endsAt: "2026-12-20T09:00" }, target: null }, f.ctx)).toMatchObject({ ok: false, fields: { endsAt: expect.any(String) } });
    expect(f.queries).toHaveLength(0);
  });
});

describe("promotions.set_active", () => {
  it("switches a promotion off at its version", async () => {
    const f = fakeCtx({ answers: [{ data: [{ id: ID, version: 4 }] }] });
    expect(await execute(setPromotionActive, { id: ID, version: 3, active: false }, f.ctx)).toEqual({ ok: true, value: { id: ID, version: 4 } });
    expect(f.queries[0].calls[0]).toEqual(["update", [{ active: false }]]);
  });

  it("passes on row-level security's refusal", async () => {
    const f = fakeCtx({ answers: [{ error: { message: "rls", code: "42501" } }] });
    expect(await execute(setPromotionActive, { id: ID, version: 3, active: true }, f.ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("gérer les promotions") });
  });
});

describe("promotions.set_cap", () => {
  it("is the owner's alone, with the second step", async () => {
    const input = { maxPercent: 30, maxAmount: 500, version: 2 };
    expect(await execute(setPromotionCap, input, fakeCtx({ role: "manager" }).ctx)).toEqual({ ok: false, refused: "denied" });
    expect(await execute(setPromotionCap, input, fakeCtx({ role: "owner", aal2: false }).ctx)).toEqual({ ok: false, refused: "mfa" });
  });

  it("stores the cap rounded to the cent, at its version", async () => {
    const f = fakeCtx({ answers: [{ data: [{ version: 3 }] }] });
    expect(await execute(setPromotionCap, { maxPercent: 33.333, maxAmount: 499.999, version: 2 }, f.ctx)).toEqual({ ok: true, value: { version: 3 } });
    expect(f.queries[0].calls[0]).toEqual(["update", [{ max_percent: 33.33, max_amount: 500 }]]);
    expect(f.refreshed).toEqual(["path:/admin/boutique/promotions"]);
  });

  it("refuses a cap out of bounds, and a stale page", async () => {
    expect(await execute(setPromotionCap, { maxPercent: 95, maxAmount: 500, version: 2 }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("de 1 à 90") });
    expect(await execute(setPromotionCap, { maxPercent: 30, maxAmount: 500, version: 2 }, fakeCtx({ answers: [{ data: [] }] }).ctx)).toMatchObject({ ok: false, conflict: expect.stringContaining("Le plafond a changé") });
  });
});

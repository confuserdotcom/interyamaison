import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { parseProduct, toValues } from "./productForm";

describe("product form", () => {
  it("round-trips a seed product", () => {
    const p = SEED_PRODUCTS[0];
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images).toEqual(p.images);
  });
  it("keeps the shot and finish of each image through a save, the old finish written as shows (ADR 0013)", () => {
    const room = { src: "/b.jpg", w: 1, h: 1, alt: { fr: "c", en: "d" }, shot: "room" };
    const p = { ...SEED_PRODUCTS[0], images: [{ src: "https://x.supabase.co/a.jpg", w: 896, h: 1152, alt: { fr: "a", en: "b" }, shot: "packshot", finish: "oak" }, room] };
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images).toEqual([{ src: "https://x.supabase.co/a.jpg", w: 896, h: 1152, alt: { fr: "a", en: "b" }, shot: "packshot", shows: { finish: "oak" } }, room]);
  });
  it("refuses a picture showing a choice the product does not offer", () => {
    const p = { ...SEED_PRODUCTS[0], images: [{ src: "/a.jpg", w: 1, h: 1, alt: { fr: "a", en: "b" }, shows: { finish: "teak" } }] };
    const r = parseProduct(toValues(p));
    expect(!r.ok && r.errors.images).toMatch(/finish = teak/);
  });
});

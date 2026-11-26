import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { parseProduct, toValues } from "./productForm";

describe("product form", () => {
  it("round-trips a seed product", () => {
    const p = SEED_PRODUCTS[0];
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images).toEqual(p.images);
  });
  it("keeps the shot and finish of each image through a save", () => {
    const p = { ...SEED_PRODUCTS[0], images: [{ src: "https://x.supabase.co/a.jpg", w: 896, h: 1152, alt: { fr: "a", en: "b" }, shot: "packshot", finish: "oak" }, { src: "/b.jpg", w: 1, h: 1, alt: { fr: "c", en: "d" }, shot: "room" }] };
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images).toEqual(p.images);
  });
});

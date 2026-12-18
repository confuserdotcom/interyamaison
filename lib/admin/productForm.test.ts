import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { parseProduct, toValues, unseenOptions } from "./productForm";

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
  it("reads and checks the rules field (ADR 0014)", () => {
    const lune = SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!;
    const v = toValues(lune);
    expect(v.rules).toBe("size=60 -> antifog=yes | L’anti-buée commence à Ø 80 cm. | Anti-fog starts at Ø 80 cm.");
    const err = (rules: string) => { const r = parseProduct({ ...v, rules }); return r.ok ? "" : r.errors.rules; };
    expect(err("size=60 -> antifog=maybe | a | b")).toMatch(/antifog=maybe/);
    expect(err("size=60 antifog=yes")).toMatch(/^Ligne 1/);
    const none = parseProduct({ ...v, rules: "" });
    expect(none.ok && none.product.rules).toBeUndefined();
  });
});

describe("the warning on save: options the 3D view does not draw (CON-169)", () => {
  const edge = "# edge | Bordure | Edge\npolished | Polie | Polished\nraw | Brute | Raw";
  it("lists a looking option with no studio parameter", () => {
    expect(unseenOptions({ config_type: "mirror", options: edge }).map((g) => g.label.fr)).toEqual(["Bordure"]);
  });
  it("is empty when the 3D view draws it, when it does not show, or with no 3D type", () => {
    expect(unseenOptions({ config_type: "mirror", options: edge.replace("Edge", "Edge | e") })).toEqual([]);
    expect(unseenOptions({ config_type: "mirror", options: edge.replace("Edge", "Edge | - | invisible") })).toEqual([]);
    expect(unseenOptions({ config_type: "", options: edge })).toEqual([]);
  });
  it("is empty for every seed product", () => {
    for (const p of SEED_PRODUCTS) expect(unseenOptions(toValues(p)), p.slug).toEqual([]);
  });
});

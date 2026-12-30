import { describe, expect, it } from "vitest";
import { type OptionGroup } from "@/lib/shop/catalog";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { parseProduct, toValues, unseenOptions } from "./productForm";
import { type RuleRow, groupRow } from "./productRows";

describe("product form", () => {
  it("round-trips a seed product", () => {
    const p = SEED_PRODUCTS[0];
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images).toEqual(p.images);
  });
  it("keeps the shot and finish of each image through a save, the old finish written as shows (ADR 0013)", () => {
    const room = { src: "/b.jpg", w: 1, h: 1, alt: { fr: "c", en: "d" }, shot: "room" };
    const p = { ...SEED_PRODUCTS[0], images: [{ src: "https://x.supabase.co/a.jpg", w: 896, h: 1152, alt: { fr: "a", en: "b" }, shot: "packshot", finish: "black" }, room] };
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images).toEqual([{ src: "https://x.supabase.co/a.jpg", w: 896, h: 1152, alt: { fr: "a", en: "b" }, shot: "packshot", shows: { finish: "black" } }, room]);
  });
  it("refuses a picture showing a choice the product does not offer", () => {
    const p = { ...SEED_PRODUCTS[0], images: [{ src: "/a.jpg", w: 1, h: 1, alt: { fr: "a", en: "b" }, shows: { finish: "teak" } }] };
    const r = parseProduct(toValues(p));
    // CON-170: said on that picture's card, no longer under the whole section
    expect(!r.ok && r.errors["images.0"]).toMatch(/finish = teak/);
  });
  it("asks for a missing English text on the English box, not on the French one already filled (CON-324)", () => {
    const r = parseProduct({ ...toValues(SEED_PRODUCTS[0]), kind_en: "", description_en: " " });
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["description_en", "kind_en"]);
  });
  // CON-170: the rules were one line of text each; they are now sentences of picked choices
  describe("rules as rows (ADR 0014)", () => {
    const lune = SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!;
    const v = toValues(lune);
    const rule = (more: Partial<RuleRow> = {}): RuleRow => ({ ...v.rules[0], ...more });
    const errors = (...rules: RuleRow[]) => { const r = parseProduct({ ...v, rules }); return r.ok ? {} : r.errors; };
    it("reads the stored rule back as it was", () => {
      expect(v.rules).toEqual([{ when: [{ k: "size", v: "60" }], not: [{ k: "antifog", v: "yes" }], fr: "L’anti-buée commence à Ø 80 cm.", en: "Anti-fog starts at Ø 80 cm." }]);
      const r = parseProduct(v);
      expect(r.ok && r.product.rules).toEqual(lune.rules);
    });
    it("refuses a value the product does not have, on that rule's card", () => {
      expect(errors(rule({ not: [{ k: "antifog", v: "maybe" }] }))["rules.0"]).toMatch(/antifog=maybe/);
    });
    it("asks for what is missing, on the line that misses it", () => {
      expect(errors(rule({ when: [{ k: "size", v: "" }] }))["rules.0.when"]).toBe("Choisissez une valeur.");
      expect(errors(rule({ not: [] }))["rules.0.not"]).toMatch(/pas possible/);
      expect(errors(rule({ not: [{ k: "size", v: "80" }] }))["rules.0.not"]).toMatch(/déjà dans « Si »/);
      expect(errors(rule({ when: [{ k: "size", v: "60" }, { k: "size", v: "80" }] }))["rules.0.when"]).toMatch(/une fois/);
      expect(errors(rule({ fr: " ", en: "" }))["rules.0.fr"]).toMatch(/raison/);
    });
    it("takes the French reason for English when English is left empty", () => {
      const r = parseProduct({ ...v, rules: [rule({ en: "" })] });
      expect(r.ok && r.product.rules?.[0].why.en).toBe("L’anti-buée commence à Ø 80 cm.");
    });
    it("says a fault of the whole set under the list: the opening choice forbidden", () => {
      const first = lune.options![0];
      expect(errors(rule({ when: [{ k: "size", v: lune.variants[0].id }], not: [{ k: first.id, v: first.values[0].id }] })).rules).toMatch(/ouverture/);
    });
    it("leaves out a card left blank, a pair half removed, and a value named twice", () => {
      const blank: RuleRow = { when: [{ k: "", v: "" }], not: [], fr: "", en: "" };
      const r = parseProduct({ ...v, rules: [blank, rule({ not: [{ k: "antifog", v: "yes" }, { k: "", v: "" }, { k: "antifog", v: "yes" }] })] });
      expect(r.ok && r.product.rules).toEqual(lune.rules);
      expect(errors(blank, rule({ when: [{ k: "size", v: "" }] }))).toHaveProperty(["rules.1.when"]);
    });
    it("no rules at all", () => {
      const none = parseProduct({ ...v, rules: [] });
      expect(none.ok && none.product.rules).toBeUndefined();
    });
  });
});

describe("the warning: options the 3D view does not draw (CON-169)", () => {
  // the same cases as with the old text form, now as the editor's rows (CON-170)
  const edge = (more: Partial<OptionGroup> = {}) => [groupRow({
    id: "edge", label: { fr: "Bordure", en: "Edge" }, ...more,
    values: [{ id: "polished", label: { fr: "Polie", en: "Polished" } }, { id: "raw", label: { fr: "Brute", en: "Raw" } }],
  })];
  it("lists a looking option with no studio parameter", () => {
    expect(unseenOptions({ config_type: "mirror", options: edge() }).map((g) => g.label.fr)).toEqual(["Bordure"]);
  });
  it("is empty when the 3D view draws it, when it does not show, or with no 3D type", () => {
    expect(unseenOptions({ config_type: "mirror", options: edge({ studio: "e" }) })).toEqual([]);
    expect(unseenOptions({ config_type: "mirror", options: edge({ looks: false }) })).toEqual([]);
    expect(unseenOptions({ config_type: "", options: edge() })).toEqual([]);
  });
  it("says nothing of an option not yet named, while it is being typed", () => {
    expect(unseenOptions({ config_type: "mirror", options: edge().map((g) => ({ ...g, fr: "", en: "" })) })).toEqual([]);
  });
  it("is empty for every seed product", () => {
    for (const p of SEED_PRODUCTS) expect(unseenOptions(toValues(p)), p.slug).toEqual([]);
  });
});

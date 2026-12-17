import { describe, expect, it } from "vitest";
import { optionsToText, parseProduct, textToOptions, toValues } from "@/lib/admin/productForm";
import { type Product, SEED_PRODUCTS } from "./catalog";
import { checkOptions, choiceLabels, choicesDelta, defaultChoices, resolveChoices, sameChoices, unseenInStudio } from "./choices";
import { type CartLine, priceLine } from "./order";
import { priceFor, priced, studioQuery } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings";

// a test product made only of data: no code knows its groups (prices here are test values, not the catalogue's)
const base = SEED_PRODUCTS.find((p) => p.config?.type === "mirror" && p.finishes?.length)!;
const P: Product = {
  ...base,
  slug: "test-options",
  options: [
    { id: "led", label: { fr: "Éclairage", en: "Lighting" }, studio: "k", values: [
      { id: "none", label: { fr: "Sans", en: "None" }, studio: null },
      { id: "warm", label: { fr: "Chaud", en: "Warm" }, delta: 300 },
    ] },
    { id: "fixing", label: { fr: "Fixation", en: "Fixing" }, values: [
      { id: "hidden", label: { fr: "Invisible", en: "Hidden" } },
      { id: "cleat", label: { fr: "Tasseau", en: "Cleat" }, delta: 50 },
    ] },
  ],
};
const v0 = P.variants[0];

const line = (over: Partial<CartLine> = {}): CartLine => ({
  id: "x", kind: "product", slug: P.slug, variant: v0.id, title: "", detail: "", qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false, ...over,
});

describe("option choices (CON-156)", () => {
  it("opens on the first value of each group", () => {
    expect(defaultChoices(P)).toEqual({ led: "none", fixing: "hidden" });
    expect(defaultChoices(base)).toEqual({});
  });

  it("fills groups not sent and refuses what the product does not offer", () => {
    expect(resolveChoices(P, { led: "warm" })).toEqual({ led: "warm", fixing: "hidden" });
    expect(resolveChoices(P, { led: "rgb" })).toBeNull();
    expect(resolveChoices(P, { colour: "red" })).toBeNull();
    expect(resolveChoices(base, undefined)).toEqual({});
  });

  it("adds the chosen supplements, and words them", () => {
    const c = { led: "warm", fixing: "cleat" };
    expect(choicesDelta(P, c)).toBe(350);
    expect(choiceLabels(P, c, "en")).toEqual(["Warm", "Cleat"]);
  });

  it("priceFor adds the options on top of size and finish", () => {
    const f = base.finishes!.at(-1)!;
    const plain = priceFor({ from: "product", product: priced(P), variant: v0.id, finish: f.id });
    const lit = priceFor({ from: "product", product: priced(P), variant: v0.id, finish: f.id, choices: { led: "warm" } });
    expect(plain.unit).toBe(v0.price + (f.delta ?? 0));
    expect(lit.unit).toBe(plain.unit + 300);
    expect(lit.choices).toEqual({ led: "warm", fixing: "hidden" });
  });

  it("a product without options prices exactly as before", () => {
    for (const p of SEED_PRODUCTS.filter((x) => !x.options?.length)) for (const v of p.variants) {
      const q = priceFor({ from: "product", product: priced(p), variant: v.id });
      expect(q.unit).toBe(v.price);
      expect(q.choices).toBeUndefined();
      for (const f of p.finishes ?? []) expect(priceFor({ from: "product", product: priced(p), variant: v.id, finish: f.id }).unit).toBe(v.price + (f.delta ?? 0));
    }
  });

  it("the order re-prices the choices and writes them down; an unknown one is refused", () => {
    const out = priceLine(line({ choices: { led: "warm" }, unit: 1 }), [priced(P)], DEFAULT_SETTINGS, undefined, "en")!;
    expect(out.unit).toBe(v0.price + 300);
    expect(out.choices).toEqual({ led: "warm", fixing: "hidden" });
    expect(out.detail).toContain("Warm");
    expect(priceLine(line({ choices: { led: "rgb" } }), [priced(P)], DEFAULT_SETTINGS)).toBeNull();
    expect(priceLine(line({ choices: { other: "x" } }), [priced(P)], DEFAULT_SETTINGS)).toBeNull();
  });

  it("a choice on a product with no options is refused, not ignored", () => {
    const plain = { ...priced(base) };
    expect(priceLine(line({ slug: base.slug, variant: base.variants[0].id, choices: { led: "warm" } }), [plain], DEFAULT_SETTINGS)).toBeNull();
  });

  it("writes a group's studio parameter into the 3D link", () => {
    expect(new URLSearchParams(studioQuery(P, v0.id, undefined, 1, { led: "warm" })!).get("k")).toBe("warm");
    expect(new URLSearchParams(studioQuery(P, v0.id, undefined, 1, { led: "none" })!).has("k")).toBe(false);
  });

  it("compares choice maps whatever the key order", () => {
    expect(sameChoices({ a: "1", b: "2" }, { b: "2", a: "1" })).toBe(true);
    expect(sameChoices(undefined, {})).toBe(true);
    expect(sameChoices({ a: "1" }, { a: "2" })).toBe(false);
  });

  it("checks the groups an editor writes", () => {
    expect(checkOptions(P)).toEqual([]);
    expect(checkOptions({ options: [{ id: "finish", label: { fr: "x", en: "x" }, values: [] }] }).length).toBeGreaterThan(0);
    expect(checkOptions({ options: [{ id: "led", label: { fr: "x", en: "x" }, values: [{ id: "a", label: { fr: "a", en: "a" }, delta: -5 }, { id: "a", label: { fr: "a", en: "" } }] }] }).length).toBe(3);
  });

  it("every seed product's options are valid", () => {
    for (const p of SEED_PRODUCTS) expect(checkOptions(p), p.slug).toEqual([]);
  });
});

describe("options in the admin form (CON-156)", () => {
  it("a group that does not show in pictures says \"invisible\", with or without a studio parameter (CON-166)", () => {
    const groups = [
      { id: "antifog", label: { fr: "Anti-buée", en: "Anti-fog" }, studio: "fog", looks: false, values: [{ id: "no", label: { fr: "Sans", en: "Without" } }, { id: "yes", label: { fr: "Avec", en: "With" }, delta: 300 }] },
      { id: "box", label: { fr: "Coffret", en: "Box" }, looks: false, values: [{ id: "no", label: { fr: "Non", en: "No" } }, { id: "yes", label: { fr: "Oui", en: "Yes" }, delta: 50 }] },
    ];
    const text = optionsToText(groups);
    expect(text).toContain("# antifog | Anti-buée | Anti-fog | fog | invisible");
    expect(text).toContain("# box | Coffret | Box | - | invisible");
    expect(textToOptions(text)).toEqual({ groups });
    expect(textToOptions("# box | Coffret | Box | - | hidden\nyes | Oui | Yes").error).toMatch(/invisible/);
  });
  it("round-trips through the text field", () => {
    const text = optionsToText(P.options);
    expect(textToOptions(text)).toEqual({ groups: P.options });
    const parsed = parseProduct(toValues(P));
    expect(parsed.ok && parsed.product.options).toEqual(P.options);
  });

  it("says what is wrong", () => {
    expect(textToOptions("warm | Chaud | Warm").error).toMatch(/# id/);
    expect(textToOptions("# led | Éclairage | Lighting\nwarm | Chaud | Warm").error).toMatch(/deux choix/);
    const parsed = parseProduct({ ...toValues(P), options: "# size | Taille | Size\na | A | A\nb | B | B" });
    expect(parsed.ok).toBe(false);
  });

  it("a product without options keeps none", () => {
    const parsed = parseProduct(toValues(base));
    expect(parsed.ok && "options" in parsed.product).toBe(false);
  });
});

describe("unseenInStudio: the looking options the 3D view does not draw (CON-169)", () => {
  const g = (id: string, over: Partial<NonNullable<Product["options"]>[number]> = {}) =>
    ({ id, label: { fr: id, en: id }, values: [{ id: "a", label: { fr: "a", en: "a" } }, { id: "b", label: { fr: "b", en: "b" } }], ...over });
  const mirror = { config: { type: "mirror" as const, query: "s=round" } };

  it("none: no option, or every looking option has a studio parameter", () => {
    expect(unseenInStudio(mirror)).toEqual([]);
    expect(unseenInStudio({ ...mirror, options: [g("led", { studio: "l" })] })).toEqual([]);
  });

  it("one: a looking option with no studio parameter", () => {
    expect(unseenInStudio({ ...mirror, options: [g("led", { studio: "l" }), g("edge")] }).map((x) => x.id)).toEqual(["edge"]);
  });

  it("never an option that does not show (looks: false)", () => {
    expect(unseenInStudio({ ...mirror, options: [g("edge", { looks: false })] })).toEqual([]);
  });

  it("nothing for a product the studio does not open", () => {
    expect(unseenInStudio({ options: [g("edge")] })).toEqual([]);
  });

  it("no seed product hides an option from its 3D view", () => {
    for (const p of SEED_PRODUCTS) expect(unseenInStudio(p), p.slug).toEqual([]);
  });
});

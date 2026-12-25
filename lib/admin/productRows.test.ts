import { describe, expect, it } from "vitest";
import { type Product, configTypes } from "@/lib/shop/catalog";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { checkOptions } from "@/lib/shop/choices";
import { pieceFromQuery } from "@/lib/shop/pieces";
import { priced, studioChoices, studioQuery } from "@/lib/shop/pricing";
import { fromQuery } from "@/lib/mirror";
import { parseProduct, toValues } from "./productForm";
import { productInput } from "./productInput";
import { type ChoiceRow, type GroupRow, type SizeRow, codesOf, readFinishes, readGroups, readSizes, retitleSize, tidySize } from "./productRows";
import { finishPresets, optionPresets } from "./studioChoices";

const faults = () => { const list: Record<string, string> = {}; return { list, fault: (p: string, m: string) => { list[p] = m; } }; };
const size = (x: Partial<SizeRow> = {}): SizeRow => ({ id: "", fr: "", en: "", price: "", dimsFr: "", dimsEn: "", ...x });
const choice = (x: Partial<ChoiceRow> = {}): ChoiceRow => ({ id: "", fr: "", en: "", swatch: "", delta: "", ...x });

describe("a product through the page and back (CON-170)", () => {
  it("opening and saving without a change keeps every product exactly as it was", () => {
    for (const p of SEED_PRODUCTS) {
      const r = parseProduct(toValues(p));
      // a missing flag and a false one are the same thing
      const flags = (x: Product) => ({ ...x, featured: !!x.featured, fragile: !!x.fragile, active: x.active !== false });
      expect(r.ok && flags(r.product), p.slug).toEqual(flags(p));
    }
  });
  it("keeps a picture's background colour, which the older page dropped on every save", () => {
    const p = { ...SEED_PRODUCTS[0], images: [{ src: "/a.jpg", w: 10, h: 20, alt: { fr: "a", en: "b" }, bg: "#aabbcc" }] };
    const r = parseProduct(toValues(p));
    expect(r.ok && r.product.images[0].bg).toBe("#aabbcc");
  });
  it("a name may hold a bar, which used to cut the line", () => {
    const p = SEED_PRODUCTS[0];
    const v = toValues(p);
    const r = parseProduct({ ...v, finishes: [{ ...v.finishes[0], fr: "Laiton | mat" }, ...v.finishes.slice(1)] });
    expect(r.ok && r.product.finishes![0].label.fr).toBe("Laiton | mat");
  });
  it("the server accepts what the page sends and refuses anything else", () => {
    for (const p of SEED_PRODUCTS) expect(productInput.safeParse({ values: toValues(p) }).success, p.slug).toBe(true);
    expect(productInput.safeParse({ values: { ...toValues(SEED_PRODUCTS[0]), variants: "60x90 | 60" } }).success).toBe(false);
    expect(productInput.safeParse({ id: "1; drop", values: toValues(SEED_PRODUCTS[0]) }).success).toBe(false);
  });
});

describe("sizes", () => {
  it("writes a measure the same way however it was typed, and leaves words alone", () => {
    for (const t of ["60x90", "60 X 90 cm", "60*90", " 60 × 90 "]) expect(tidySize(t)).toBe("60 × 90 cm");
    expect(tidySize("ø80")).toBe("Ø 80 cm");
    expect(tidySize("rond 80 cm")).toBe("Ø 80 cm");
    expect(tidySize("120")).toBe("120 cm");
    expect(tidySize("Rouleau 0,53 × 10 m")).toBe("Rouleau 0,53 × 10 m");
  });
  it("a new measure is filled in everywhere from one typing", () => {
    expect(retitleSize(size(), "70x100")).toEqual(size({ id: "70x100", fr: "70 × 100 cm", en: "70 × 100 cm", dimsFr: "70 × 100 cm", dimsEn: "70 × 100 cm" }));
  });
  it("another measure is another size: its code follows, so the 3D studio never prices the old one", () => {
    const row = size({ id: "60x90", fr: "60 × 90 cm", en: "60 × 90 cm", price: "1890", dimsFr: "60 × 90 cm, 9 kg", dimsEn: "60 × 90 cm" });
    expect(retitleSize(row, "70x100")).toMatchObject({ id: "70x100", en: "70 × 100 cm", dimsEn: "70 × 100 cm", dimsFr: "60 × 90 cm, 9 kg", price: "1890" });
    expect(retitleSize(row, "Grand modèle").id).toBe("60x90");
    expect(retitleSize(size({ id: "std", fr: "Modèle atelier" }), "45x60").id).toBe("std");
  });
  it("reads a price as people write it, and never guesses one", () => {
    const read = (price: string) => { const f = faults(); const [v] = readSizes([size({ fr: "60 cm", price })], f.fault); return f.list["variants.0.price"] ? null : v.price; };
    expect(read("1 890")).toBe(1890);
    expect(read("1890 DH")).toBe(1890);
    expect(read("0")).toBe(0);
    for (const bad of ["", "-5", "18,90", "1.890", "abc"]) expect(read(bad), bad).toBeNull();
  });
  it("takes 0 on every size as a piece on quote, and refuses 0 on one size only (CON-457)", () => {
    const f = faults();
    expect(readSizes([size({ fr: "60 cm", price: "0" }), size({ fr: "80 cm", price: "0" })], f.fault).map((v) => v.price)).toEqual([0, 0]);
    expect(f.list).toEqual({});
    readSizes([size({ fr: "60 cm", price: "0" }), size({ fr: "80 cm", price: "900" })], f.fault);
    expect(Object.keys(f.list)).toEqual(["variants.0.price"]);
  });
  it("points at the line that is wrong, counting the empty ones it leaves out", () => {
    const f = faults();
    const out = readSizes([size({ fr: "60 × 90 cm", price: "100" }), size(), size({ fr: "60x90", price: "200" }), size({ price: "5" })], f.fault);
    expect(out).toHaveLength(3);
    expect(Object.keys(f.list)).toEqual(["variants.3.fr"]);
    const g = faults();
    readSizes([size({ id: "60x90", fr: "a", price: "1" }), size({ id: "60x90", fr: "b", price: "1" })], g.fault);
    expect(Object.keys(g.list)).toEqual(["variants.1.fr"]);
    const none = faults();
    readSizes([size()], none.fault);
    expect(Object.keys(none.list)).toEqual(["variants"]);
  });
});

describe("codes nobody types", () => {
  it("a new row gets its own code and never one already used", () => {
    const f = faults();
    const out = readFinishes([choice({ fr: "Noyer" }), choice({ id: "noyer", fr: "Noyer huilé" }), choice({ fr: "Noyer" })], f.fault);
    expect(out.map((x) => x.id)).toEqual(["noyer-2", "noyer", "noyer-3"]);
    expect(f.list).toEqual({});
  });
  it("an option may be called like the product's own fields", () => {
    const f = faults();
    const values = [choice({ fr: "Sans" }), choice({ fr: "Avec", delta: "50" })];
    const groups = readGroups([{ id: "", fr: "Size", en: "", studio: "", looks: true, values }], f.fault);
    expect(groups[0].id).toBe("size-2");
    expect(checkOptions({ options: groups })).toEqual([]);
    expect(f.list).toEqual({});
  });
});

describe("ready-made finishes and options from the studio", () => {
  const sizes = [{ id: "60x90", label: { fr: "60", en: "60" }, price: 1000, dims: { fr: "60", en: "60" } }];
  it("each one is complete: a name in both languages, a colour, a code of its own", () => {
    for (const type of configTypes) {
      const f = faults();
      const presets = finishPresets(type);
      expect(presets.length, type).toBeGreaterThan(2);
      for (const x of presets) expect([x.fr, x.en, x.swatch].every((s) => s && !/undefined/.test(s)), `${type} ${x.id}`).toBe(true);
      expect(readFinishes(presets, f.fault).map((x) => x.id)).toEqual(presets.map((x) => x.id));
      expect(f.list).toEqual({});
    }
    expect(finishPresets("")).toEqual([]);
  });
  it("each choice of each option really changes the studio piece, and is read back from it", () => {
    for (const type of configTypes) for (const g of optionPresets(type)) {
      const f = faults();
      const options = readGroups([g as GroupRow], f.fault);
      expect([f.list, checkOptions({ options })], `${type} ${g.id}`).toEqual([{}, []]);
      const p = priced({ ...SEED_PRODUCTS[0], slug: "x", variants: sizes, finishes: undefined, rules: undefined, options, config: { type, query: "" } });
      for (const v of options[0].values) {
        const q = new URLSearchParams(studioQuery(p, "60x90", undefined, 1, { [g.id]: v.id })!);
        const spec = type === "mirror" ? fromQuery(q) : pieceFromQuery(type, q);
        expect(studioChoices(p, spec)[g.id], `${type} ${g.id}=${v.id}`).toBe(v.id);
      }
    }
  });
});

describe("codesOf: the codes a save will give (CON-170, the rules editor)", () => {
  const ids = (v: ReturnType<typeof toValues>) => {
    const no = () => {};
    return { sizes: readSizes(v.variants, no).map((x) => x.id), finishes: readFinishes(v.finishes, no).map((x) => x.id), options: readGroups(v.options, no).map((g) => ({ id: g.id, values: g.values.map((x) => x.id) })) };
  };
  const filled = <T,>(xs: T[], blank: (x: T) => boolean) => xs.filter((x) => !blank(x));
  it("are the readers' codes, row for row, on every seed product", () => {
    for (const p of SEED_PRODUCTS) expect(codesOf(toValues(p)), p.slug).toEqual(ids(toValues(p)));
  });
  it("give new rows the code the save gives them, and a blank row none", () => {
    const v = toValues(SEED_PRODUCTS.find((p) => p.options?.length && p.finishes?.length)!);
    const blankSize = { id: "", fr: "", en: "", price: "", dimsFr: "", dimsEn: "" };
    const choice = (fr: string) => ({ id: "", fr, en: "", swatch: "", delta: "" });
    v.variants = [v.variants[0], blankSize, { ...blankSize, fr: "Sur mesure", price: "900" }, ...v.variants.slice(1)];
    v.finishes = [...v.finishes, choice(v.finishes[0].fr), choice("")];
    v.options = [...v.options, { id: "", fr: "Size", en: "", studio: "", looks: true, values: [choice("Oui"), choice(""), choice("Non")] }];
    const c = codesOf(v), r = ids(v);
    expect(c.sizes[1]).toBe("");
    expect(filled(c.sizes, (x) => !x)).toEqual(r.sizes);
    expect(filled(c.finishes, (x) => !x)).toEqual(r.finishes);
    expect(c.options.at(-1)!.id).toBe("size-2");
    expect(c.options.map((g) => ({ id: g.id, values: filled(g.values, (x) => !x) }))).toEqual(r.options);
  });
});

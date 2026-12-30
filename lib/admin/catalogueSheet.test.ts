import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { LUNE, WITH_LUNE } from "@/lib/shop/testLune";
import { type Sheets, HEADERS, codeFrom, describeChanges, productsToSheets, readCsv, readDirhams, readYes, sheetsToProducts, writeCsv } from "./catalogueSheet";

const seedSheets = (products = SEED_PRODUCTS) => productsToSheets(products);
const viaCsv = (s: Sheets): Sheets => ({ products: readCsv(writeCsv(s.products)), sizes: readCsv(writeCsv(s.sizes)), choices: readCsv(writeCsv(s.choices)) });
/** one sheet with a row changed: `edit` gets the row as header-to-cell and returns the cells to change */
const edit = (sheet: string[][], row: number, cells: Record<string, string>) =>
  sheet.map((r, i) => (i === row ? r.map((c, j) => cells[sheet[0][j]] ?? c) : r));

describe("CSV", () => {
  it("reads what Excel, Numbers and Google Sheets write", () => {
    expect(readCsv('﻿a;b\r\n"x;1";"two\nlines"\r\n\r\n')).toEqual([["a", "b"], ["x;1", "two\nlines"]]);
    expect(readCsv("a\tb\nc\td")).toEqual([["a", "b"], ["c", "d"]]);
    expect(readCsv('a,b\n"say ""hi""",2')).toEqual([["a", "b"], ['say "hi"', "2"]]);
  });
  it("writes what it reads", () => {
    const s = [["a", "b, c"], ["line\nbreak", ' "q" ']];
    expect(readCsv(writeCsv(s))).toEqual(s);
  });
});

describe("reading cells", () => {
  it("makes short codes from names", () => {
    expect(codeFrom("60 × 90 cm")).toBe("60x90");
    expect(codeFrom("Ø 80 cm")).toBe("80");
    expect(codeFrom("Laiton brossé")).toBe("laiton-brosse");
    expect(codeFrom("Arbre d’or")).toBe("arbre-d-or");
  });
  it("reads dirhams and yes or no", () => {
    expect(readDirhams("1 890 DH", null)).toBe(1890);
    expect(readDirhams("2 190", null)).toBe(2190);
    expect(readDirhams("", 0)).toBe(0);
    expect(readDirhams("1.890", null)).toBeNull();
    expect(readDirhams("-5", null)).toBeNull();
    expect(readYes("Oui", false)).toBe(true);
    expect(readYes("", true)).toBe(true);
    expect(readYes("maybe", true)).toBeNull();
  });
});

describe("the sheets of the test data", () => {
  it("give back every product exactly, with no problem", () => {
    const r = sheetsToProducts(viaCsv(seedSheets()), SEED_PRODUCTS);
    expect(r.problems).toEqual([]);
    expect(r.products.map((x) => x.product)).toEqual(SEED_PRODUCTS);
    expect(r.products.every((x) => !x.isNew && !x.hidden)).toBe(true);
  });
  it("are the files in catalogue/ (run npm run catalogue:export -- --from-code --force after changing the test data)", () => {
    const s = seedSheets();
    for (const f of ["products", "sizes", "choices"] as const)
      expect(readFileSync(`catalogue/${f}.csv`, "utf8"), f).toBe(writeCsv(s[f]));
  });
  it("say nothing changed", () => {
    for (const x of sheetsToProducts(seedSheets(), SEED_PRODUCTS).products)
      expect(describeChanges(SEED_PRODUCTS.find((p) => p.slug === x.product.slug)!, x.product)).toEqual([]);
  });
});

describe("a filled-in sheet", () => {
  const s = seedSheets();
  const sable = SEED_PRODUCTS[0];

  it("changes a price, and says so", () => {
    const r = sheetsToProducts({ ...s, sizes: edit(s.sizes, 1, { "price (DH)": "2 100 DH" }) }, SEED_PRODUCTS);
    expect(r.problems).toEqual([]);
    const after = r.products[0].product;
    expect(after.variants[0].price).toBe(2100);
    expect(describeChanges(sable, after)).toEqual(["60 × 90 cm: price 500 DH → 2 100 DH"]);
  });
  it("keeps pictures and the studio preset, which the sheets do not hold", () => {
    const after = sheetsToProducts(s, SEED_PRODUCTS).products[0].product;
    expect(after.images).toEqual(sable.images);
    expect(after.config).toEqual(sable.config);
  });
  it("adds a new product with blank codes, the product column carried down, saved hidden until it has a picture", () => {
    const products = [...s.products, ["", "Mirrors", "Arche", "Miroir arche", "Arch mirror", "", "", "Une arche.", "An arch.", "Verre 5 mm", "5 mm glass", "5", "8", "oui", "oui", "", "", "entree"]];
    const sizes = [...s.sizes, ["Arche", "50 × 100 cm", "50 × 100 cm", "1500", "", "", ""], ["", "60 × 120 cm", "60 × 120 cm", "1900", "", "", ""]];
    const choices = [...s.choices, ["arche", "Cadre", "Frame", "Laiton", "Brass", "", "#a8865a", "", ""], ["", "", "", "Noir", "Black", "100", "", "", ""]];
    const r = sheetsToProducts({ products, sizes, choices }, SEED_PRODUCTS);
    expect(r.problems).toEqual([]);
    const arche = r.products.find((x) => x.product.slug === "arche")!;
    expect(arche).toMatchObject({ isNew: true, hidden: true, product: { category: "miroirs", active: false, fragile: true, images: [] } });
    expect(arche.product.variants.map((v) => v.id)).toEqual(["50x100", "60x120"]);
    expect(arche.product.options).toEqual([{ id: "frame", label: { fr: "Cadre", en: "Frame" }, values: [
      { id: "brass", label: { fr: "Laiton", en: "Brass" }, swatch: "#a8865a" },
      { id: "black", label: { fr: "Noir", en: "Black" }, delta: 100 },
    ] }]);
  });
  it("lists every problem with its file and line, in plain words", () => {
    const bad = sheetsToProducts({
      products: edit(s.products, 1, { family: "lamps", "description (en)": "", rooms: "garage" }),
      sizes: [...edit(s.sizes, 2, { "price (DH)": "1.890" }), ["nobody", "1", "1", "10", "", "", ""]],
      choices: edit(s.choices, 1, { colour: "" }),
    }, SEED_PRODUCTS).problems.join("\n");
    expect(bad).toMatch(/products\.csv line 2: family "lamps"/);
    expect(bad).toMatch(/products\.csv line 2: the description is needed in French and in English/);
    expect(bad).toMatch(/room "garage"/);
    expect(bad).toMatch(/sizes\.csv line 3: price: a whole number of dirhams/);
    expect(bad).toMatch(/product "nobody" is not in products\.csv/);
    expect(bad).toMatch(/choices\.csv line 2: a finish needs a colour/);
  });
  it("refuses a missing column and two sizes with one code", () => {
    expect(sheetsToProducts({ ...s, sizes: s.sizes.map((r) => r.slice(0, 3)) }, SEED_PRODUCTS).problems[0]).toMatch(/sizes\.csv: missing columns "price \(DH\)"/);
    const twice = [...s.sizes, [sable.slug, "x", "x", "10", "", "", sable.variants[0].id]];
    expect(sheetsToProducts({ ...s, sizes: twice }, SEED_PRODUCTS).problems.join(" ")).toMatch(/already has a size with code "60x90"/);
  });
  it("warns, without refusing, about an option the 3D view does not draw (CON-169)", () => {
    expect(sheetsToProducts(s, SEED_PRODUCTS).warnings).toEqual([]);
    const edge = (fr: string, en: string, code: string) => [sable.slug, "Bordure", "Edge", fr, en, "", "", "edge", code];
    const r = sheetsToProducts({ ...s, choices: [...s.choices, edge("Polie", "Polished", "polished"), edge("Brute", "Raw", "raw")] }, SEED_PRODUCTS);
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([expect.stringMatching(/^choices\.csv, Sable: the 3D view does not show "edge"/)]);
    expect(r.products.find((x) => x.product.slug === sable.slug)!.product.options?.map((g) => g.id)).toEqual(["edge"]);
  });
  it("runs the admin form's own checks", () => {
    const one = sheetsToProducts({ ...s, choices: [s.choices[0], [sable.slug, "Lumière", "Light", "Chaude", "Warm", "", "", "", ""]] }, SEED_PRODUCTS);
    expect(one.problems.join(" ")).toMatch(/choices\.csv, Sable: .*au moins deux choix/);
  });
  it("reads rules.csv, refuses a rule that cannot work, and keeps the rules when the file is left out (ADR 0014)", () => {
    const lune = LUNE, s = seedSheets(WITH_LUNE);
    expect(s.rules).toEqual([[...HEADERS.rules], [lune.slug, "size=60", "antifog=yes", lune.rules![0].why.fr, lune.rules![0].why.en]]);
    const none = sheetsToProducts({ ...s, rules: [s.rules[0]] }, WITH_LUNE).products.find((x) => x.product.slug === lune.slug)!;
    expect(none.product.rules).toBeUndefined();
    expect(describeChanges(lune, none.product)).toEqual(["rules: 1 before, 0 after"]);
    const kept = sheetsToProducts({ products: s.products, sizes: s.sizes, choices: s.choices }, WITH_LUNE).products.find((x) => x.product.slug === lune.slug)!;
    expect(kept.product.rules).toEqual(lune.rules);
    const bad = sheetsToProducts({ ...s, rules: [s.rules[0], [lune.slug, "size=40", "antifog=yes", "a", "b"], [lune.slug, "size 60", "antifog=yes", "a", "b"]] }, WITH_LUNE).problems.join("\n");
    expect(bad).toMatch(/rules\.csv line 3: écrivez les choix/);
    expect(bad).toMatch(/rules\.csv, Lune: .*« size=40 »/);
  });
  it("takes a product off sale", () => {
    const r = sheetsToProducts({ ...s, products: edit(s.products, 1, { "on sale": "non" }) }, SEED_PRODUCTS);
    expect(describeChanges(sable, r.products[0].product)).toEqual(["taken off sale"]);
  });
});

import { describe, expect, it } from "vitest";
import { type Product } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { changesKey, priceChanges, priceRange } from "./priceChanges";
import { lowestPrice, priceFor, priced } from "./pricing";
import { allConfigurations, ruleErrors } from "./rules";

// Sable with a dearer black strip, and prices of its own: the catalogue’s move with the owner’s list
const sable: Product = { ...SEED_PRODUCTS[0], variants: SEED_PRODUCTS[0].variants.map((v, i) => ({ ...v, price: [1890, 2790, 3490][i] ?? 1890 })), finishes: SEED_PRODUCTS[0].finishes!.map((f, i) => (i === 2 ? { ...f, delta: 150 } : f)) }, lune = SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!;
const copy = (p: Product) => structuredClone(p);
const edit = (p: Product, f: (p: Product) => void) => { const c = copy(p); f(c); return c; };

describe("what a save does to prices (CON-170)", () => {
  it("says nothing when no price moves", () => {
    for (const p of SEED_PRODUCTS) expect(priceChanges(p, copy(p)), p.slug).toEqual([]);
    expect(priceChanges(sable, edit(sable, (p) => { p.name = "Dune"; p.variants[0].label.fr = "Petit"; p.variants.reverse(); p.finishes!.splice(1, 1); }))).toEqual([]);
  });
  it("shows a size before and after, a new one and one taken away", () => {
    const after = edit(sable, (p) => { p.variants[0].price = 1950; p.variants.splice(1, 1); p.variants.push({ id: "70x70", label: { fr: "70 × 70 cm", en: "70 × 70 cm" }, price: 1700, dims: { fr: "", en: "" } }); });
    expect(priceChanges(sable, after).map((c) => [c.id, c.before, c.after])).toEqual([["60x90", 1890, 1950], ["80x120", 2790, null], ["70x70", null, 1700]]);
  });
  it("shows a supplement by its name", () => {
    const after = edit(lune, (p) => { p.options![0].values[1].delta = 500; });
    expect(priceChanges(lune, after)).toEqual([{ what: "extra", id: "antifog/yes", label: { fr: "Anti-buée : Avec anti-buée", en: "Anti-fog: With anti-fog" }, before: 450, after: 500 }]);
  });
  it("putting a dearer choice first moves the price the page opens on, and that is said", () => {
    const after = edit(sable, (p) => { p.finishes!.unshift(...p.finishes!.splice(2, 1)); });
    expect(priceChanges(sable, after).map((c) => c.after! - c.before!)).toEqual([150, 150, 150]);
  });
  it("no configuration can change price without the list saying something", () => {
    const edits: ((p: Product) => void)[] = [
      ...sable.variants.map((_, i) => (p: Product) => { p.variants[i].price += 10; }),
      ...sable.finishes!.map((_, i) => (p: Product) => { p.finishes![i].delta = (p.finishes![i].delta ?? 0) + 10; }),
      (p) => { p.finishes!.reverse(); },
      (p) => { p.finishes!.unshift(...p.finishes!.splice(2, 1)); },
      (p) => { p.options = [{ id: "box", label: { fr: "b", en: "b" }, values: [{ id: "a", label: { fr: "a", en: "a" } }, { id: "b", label: { fr: "b", en: "b" }, delta: 5 }] }]; },
      (p) => { p.options = [{ id: "box", label: { fr: "b", en: "b" }, values: [{ id: "a", label: { fr: "a", en: "a" }, delta: 5 }, { id: "b", label: { fr: "b", en: "b" } }] }]; },
    ];
    const all = (p: Product) => new Map(allConfigurations(p)!.map((c) => [`${c.size}/${c.finish}`, priceFor({ from: "product", product: priced(p), variant: c.size, finish: c.finish, choices: c.choices }).unit]));
    let moved = 0;
    for (const f of edits) {
      const after = edit(sable, f), b = all(sable), a = all(after);
      if ([...a].every(([k, n]) => b.get(k) === n) && !after.options) continue;
      moved++;
      expect(priceChanges(sable, after).length).toBeGreaterThan(0);
    }
    expect(moved).toBeGreaterThanOrEqual(8);
  });
  it("the key names one list only", () => {
    const at = (price: number) => changesKey(priceChanges(sable, edit(sable, (p) => { p.variants[0].price = price; })));
    expect(at(1950)).toBe(at(1950));
    expect(at(1950)).not.toBe(at(1960));
  });
});

describe("the price range beside the form", () => {
  it("runs from the shop's own lowest price to the dearest configuration a client may choose", () => {
    for (const p of SEED_PRODUCTS) {
      const r = priceRange(priced(p))!;
      expect(r.from, p.slug).toBe(lowestPrice(priced(p)).unit);
      const sold = allConfigurations(p)!.filter((c) => !ruleErrors(p, c).length);
      const prices = sold.map((c) => priceFor({ from: "product", product: priced(p), variant: c.size, finish: c.finish, choices: c.choices }).unit);
      expect([r.from, r.to], p.slug).toEqual([Math.min(...prices), Math.max(...prices)]);
    }
    expect(priceRange({ ...priced(sable), variants: [] })).toBeNull();
  });
});

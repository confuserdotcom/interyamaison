// What the server stores must be what the server priced (CON-99).
//
// These are known bugs, pinned with `it.fails`: vitest reports them green while the bug is
// there and red as soon as someone fixes it, so the fix must switch them to plain `it`.
// Each body is one assertion, so it can only "fail" for the reason it names.

import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./catalog";
import { type CartLine, priceLine, totals } from "./order";
import { priced } from "./pricing";
import { DEFAULT_SETTINGS } from "./settings";

const PRODUCTS = SEED_PRODUCTS.map(priced);
const mirror = SEED_PRODUCTS.find((p) => p.category === "miroirs" && p.variants.length > 1 && p.finishes?.length)
  ?? SEED_PRODUCTS.find((p) => p.category === "miroirs" && p.variants.length > 1)!;
const small = mirror.variants[0];
const big = mirror.variants.at(-1)!;

const line = (over: Partial<CartLine> = {}): CartLine => ({
  id: "a", kind: "product", slug: mirror.slug, variant: small.id, title: mirror.name, detail: small.label.fr,
  qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false, ...over,
});

describe("checkout stores only what it priced", () => {
  it("prices a known line from the catalogue, not from the browser's unit", () => {
    expect(big.price).toBeGreaterThan(small.price);
    expect(priceLine(line(), PRODUCTS, DEFAULT_SETTINGS)?.unit).toBe(small.price);
  });

  it.fails("CON-99: a product line's detail is written by the server, not copied from the browser", () => {
    const out = priceLine(line({ detail: big.label.fr }), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(out.detail).not.toBe(big.label.fr);
  });

  it.fails("CON-99: an unknown variant is refused, not priced as the first one", () => {
    expect(priceLine(line({ variant: "999x999" }), PRODUCTS, DEFAULT_SETTINGS)).toBeNull();
  });

  it.fails("CON-99: an unknown finish is refused, not priced without its extra", () => {
    expect(priceLine(line({ finish: "not-a-finish" }), PRODUCTS, DEFAULT_SETTINGS)).toBeNull();
  });

  it.fails("CON-99: an unknown delivery zone is refused, not charged as Oujda", () => {
    const l = priceLine(line(), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(() => totals([l], "not-a-zone", DEFAULT_SETTINGS)).toThrow();
  });
});

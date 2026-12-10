// What the server stores must be what the server priced (CON-99).
//
// These were known bugs, pinned with `it.fails` until CON-99 fixed them.

import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./catalog";
import { type CartLine, priceLine, totals } from "./order";
import { finishOf } from "./catalog";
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

  it("CON-99: a product line's detail is written by the server, not copied from the browser", () => {
    const out = priceLine(line({ detail: big.label.fr }), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(out.detail).not.toBe(big.label.fr);
  });

  it("CON-99: an unknown variant is refused, not priced as the first one", () => {
    expect(priceLine(line({ variant: "999x999" }), PRODUCTS, DEFAULT_SETTINGS)).toBeNull();
  });

  it("CON-99: an unknown finish is refused, not priced without its extra", () => {
    expect(priceLine(line({ finish: "not-a-finish" }), PRODUCTS, DEFAULT_SETTINGS)).toBeNull();
  });

  it("CON-99: an unknown delivery zone is refused, not charged as Oujda", () => {
    const l = priceLine(line(), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(() => totals([l], "not-a-zone", DEFAULT_SETTINGS)).toThrow();
  });

  it("CON-99: the server writes the title and detail in the client's language, from what it priced", () => {
    const f = mirror.finishes?.at(-1);
    const out = priceLine(line({ variant: big.id, finish: f?.id, title: "x", detail: "y" }), PRODUCTS, DEFAULT_SETTINGS, undefined, "en")!;
    expect(out.title).toBe(`${mirror.name} — ${mirror.kind.en}`);
    expect(out.detail).toBe([big.label.en, f?.label.en].filter(Boolean).join(", "));
    expect(out.unit).toBe(big.price + (f?.delta ?? 0));
  });

  it("CON-99: a known finish and a line with no finish are both still priced", () => {
    expect(priceLine(line({ finish: undefined }), PRODUCTS, DEFAULT_SETTINGS)?.unit).toBe(small.price);
    const f = mirror.finishes?.[0];
    if (f) expect(priceLine(line({ finish: f.id }), PRODUCTS, DEFAULT_SETTINGS)?.unit).toBe(small.price + (f.delta ?? 0));
  });

  it("CON-99: a neon colour picked from the spectrum is still a known finish", () => {
    const neon = SEED_PRODUCTS.find((p) => p.config?.type === "neon" && p.variants.length);
    if (!neon) return;
    const colour = "#ff3366";
    const out = priceLine({ ...line(), slug: neon.slug, variant: neon.variants[0].id, finish: colour }, PRODUCTS, DEFAULT_SETTINGS);
    expect(!!out).toBe(!!finishOf(neon, colour));
  });
});

// Every catalogue piece, size and finish costs what it cost before CON-99: the fix changes
// which lines are accepted, never a price.
describe("CON-99 changes no price", () => {
  it("prices every seed product, size and finish as priceFor does", async () => {
    const { priceFor } = await import("./pricing");
    let n = 0;
    for (const p of SEED_PRODUCTS) {
      for (const v of p.variants) {
        for (const f of [undefined, ...(p.finishes ?? [])]) {
          const want = priceFor({ from: "product", product: priced(p), variant: v.id, finish: f?.id }, DEFAULT_SETTINGS.rates);
          const got = priceLine({ ...line(), slug: p.slug, variant: v.id, finish: f?.id }, PRODUCTS, DEFAULT_SETTINGS);
          expect(got?.unit, `${p.slug} ${v.id} ${f?.id}`).toBe(want.unit);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(50);
  });
});

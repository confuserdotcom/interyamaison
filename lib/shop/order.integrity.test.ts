// What the server stores must be what the server priced (CON-99).
//
// These were known bugs, pinned with `it.fails` until CON-99 fixed them.

import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./catalog";
import { type CartLine, liveLines, priceLine, totals } from "./order";
import { finishOf } from "./catalog";
import { fromAddress } from "@/lib/design/document";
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

  it("CON-106: the cart keeps a line no longer sold, in its place, marked; the others are priced as usual", () => {
    const lines = [line({ id: "old", slug: "no-longer-sold" }), line({ id: "ok" }), line({ id: "size", variant: "999x999" })];
    const live = liveLines(lines, PRODUCTS, DEFAULT_SETTINGS);
    expect(live.map((l) => [l.id, !!l.gone])).toEqual([["old", true], ["ok", false], ["size", true]]);
    expect(live[1]).toEqual(priceLine(lines[1], PRODUCTS, DEFAULT_SETTINGS));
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

describe("the design on an order line never changes its price (CON-20)", () => {
  const at = (q: string) => fromAddress(new URLSearchParams(q));
  const query = "type=neon&text=salam&w=90";
  const neon = (over: Partial<CartLine> = {}) => line({ kind: "custom", slug: undefined, variant: undefined, config: { type: "neon", query }, ...over });
  const alone = priceLine(neon(), PRODUCTS, DEFAULT_SETTINGS)!;

  it("keeps the design of the piece it priced", () => {
    const design = at(`${query}&r=salon&x=40&y=170`);
    const out = priceLine(neon({ design }), PRODUCTS, DEFAULT_SETTINGS)!;
    expect(out.design).toEqual(design);
    expect({ ...out, design: undefined }).toEqual({ ...alone, design: undefined });
  });

  it("drops a design of another piece, or one that is not a design, and still takes the order", () => {
    for (const design of [at("type=neon&text=salam&w=200"), at("s=arch"), { v: 1 }, "x"]) {
      const out = priceLine(neon({ design: design as never }), PRODUCTS, DEFAULT_SETTINGS)!;
      expect(out.design).toBeUndefined();
      expect(out.unit).toBe(alone.unit);
    }
  });

  it("keeps a catalogue piece's design only when it is that product in that size", () => {
    let kept = 0;
    for (const p of SEED_PRODUCTS.filter((x) => x.config)) {
      const design = at(p.config!.query);
      for (const v of p.variants) {
        const l = line({ slug: p.slug, variant: v.id, finish: p.finishes?.[0]?.id });
        const out = priceLine({ ...l, design }, PRODUCTS, DEFAULT_SETTINGS);
        expect(out?.unit).toBe(priceLine(l, PRODUCTS, DEFAULT_SETTINGS)?.unit);
        if (out?.design) kept++;
      }
      const other = at(p.config!.type === "neon" ? "s=arch" : query);
      expect(priceLine(line({ slug: p.slug, variant: p.variants[0].id, finish: p.finishes?.[0]?.id, design: other }), PRODUCTS, DEFAULT_SETTINGS)?.design).toBeUndefined();
    }
    // some products open in the studio exactly as they are sold: theirs stays, on one size only
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThanOrEqual(SEED_PRODUCTS.filter((x) => x.config).length);
  });
});

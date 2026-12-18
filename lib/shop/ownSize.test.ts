import { describe, expect, it } from "vitest";
import { fromQuery } from "../mirror";
import { SEED_PRODUCTS } from "./catalog";
import { ownSize, ownSizeLimits } from "./ownSize";
import { pieceFromQuery } from "./pieces";
import { DEFAULT_RATES, priceFor } from "./pricing";

const bySlug = (s: string) => SEED_PRODUCTS.find((p) => p.slug === s)!;
const first = (s: string) => { const p = bySlug(s); return { p, chosen: { variant: p.variants[0].id, finish: p.finishes?.[0]?.id } }; };

describe("a product at the client's own size (CON-295)", () => {
  it("is offered for mirrors, art and wood; not for a neon or a wallpaper", () => {
    for (const p of SEED_PRODUCTS) expect(!!ownSizeLimits(p), p.slug).toBe(["mirror", "art", "wood"].includes(p.config?.type ?? ""));
  });

  it("opens in the studio as the same size and price, for every product that offers it", () => {
    for (const p of SEED_PRODUCTS.filter((x) => ownSizeLimits(x))) {
      const o = ownSize(p, { width: 75, height: 110 }, { variant: p.variants[0].id, finish: p.finishes?.[0]?.id }, DEFAULT_RATES)!;
      const q = new URLSearchParams(o.query);
      const spec = p.config!.type === "mirror" ? fromQuery(q) : pieceFromQuery(p.config!.type as "art" | "wood", q);
      expect("height" in spec && [spec.width, spec.height], p.slug).toEqual([o.width, o.height]);
      expect(q.get("from")).toBe(p.slug);
      expect(o.quote.unit, p.slug).toBe(priceFor({ from: "studio", spec, product: p, qty: 1 }, DEFAULT_RATES).unit);
    }
  });

  it("costs the catalogue price at a catalogue size", () => {
    const { p, chosen } = first("miroir-organique-laiton");
    expect(ownSize(p, { width: 80, height: 120 }, chosen, DEFAULT_RATES)!.quote.unit).toBe(p.variants.find((v) => v.id === "80x120")!.price);
  });

  it("asks one measure for a round, and says the size really made", () => {
    const { p, chosen } = first("miroir-rond-led");
    expect(ownSizeLimits(p)!.single).toBe(true);
    const o = ownSize(p, { width: 72, height: 0 }, chosen, DEFAULT_RATES)!;
    expect([o.width, o.height]).toEqual([70, 70]);
  });

  it("refuses a size outside the limits, or none", () => {
    const { p, chosen } = first("miroir-organique-laiton");
    const { width, height } = ownSizeLimits(p)!;
    for (const at of [{ width: width[0] - 1, height: 100 }, { width: width[1] + 1, height: 100 }, { width: 80, height: height[1] + 1 }, { width: NaN, height: 100 }]) expect(ownSize(p, at, chosen, DEFAULT_RATES)).toBeNull();
  });
});

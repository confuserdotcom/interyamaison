import { describe, expect, it } from "vitest";
import { SEED_PRODUCTS } from "./seed";
import { deliveryFor, largeFee, productSide, studioSide } from "./delivery";
import { type CartLine, totals } from "./order";
import { priceLine } from "./priceLine";
import { pieceFromQuery } from "./pieces";
import { DEFAULT_SETTINGS as s } from "./settings";

const zone = (id: string) => s.zones.find((z) => z.id === id)!;
const glass = (side: number, unit: number, qty = 1) => ({ side, unit, qty, fragile: true });
const wood = (side: number, unit: number, qty = 1) => ({ side, unit, qty, fragile: false });

describe("delivery of large pieces (CON-299)", () => {
  it("adds nothing at a limit, and the share just over it", () => {
    expect(largeFee({ side: 100, unit: 2790 }, s.large)).toBe(0);
    expect(largeFee({ side: 101, unit: 2790 }, s.large)).toBe(140);
    expect(largeFee({ side: 150, unit: 3990 }, s.large)).toBe(200);
    expect(largeFee({ side: 151, unit: 3990 }, s.large)).toBe(400);
  });

  it.each([
    ["oujda", 0, 140, 400],
    // glass outside Oujda: the higher of the share and the 120 DH packing, never both
    ["oriental", 210, 230, 490],
    ["maroc", 270, 290, 550],
    ["abroad", 0, 0, 0],
  ])("%s: glass of 90, 120 and 160 cm", (id, small, large, larger) => {
    expect(deliveryFor([glass(90, 2000)], zone(id), s).amount).toBe(small);
    expect(deliveryFor([glass(120, 2790)], zone(id), s).amount).toBe(large);
    expect(deliveryFor([glass(160, 3990)], zone(id), s).amount).toBe(larger);
  });

  it("keeps the packing when the share is lower, and says only the part large pieces add", () => {
    expect(deliveryFor([glass(110, 1000)], zone("maroc"), s)).toEqual({ amount: 270, large: 0 });
    expect(deliveryFor([glass(120, 2790)], zone("maroc"), s)).toEqual({ amount: 290, large: 140 });
    expect(deliveryFor([glass(90, 900), wood(240, 4000)], zone("maroc"), s)).toEqual({ amount: 670, large: 400 });
  });

  it("counts each piece of the order", () => {
    expect(deliveryFor([glass(120, 2790, 3)], zone("oujda"), s).amount).toBe(420);
  });

  it("reads the size of a catalogue piece and of a studio piece; wallpaper has none", () => {
    const p = SEED_PRODUCTS.find((x) => x.slug === "miroir-rond-led")!;
    expect(productSide(p, "80")).toBe(80);
    expect(productSide({ category: "miroirs", variants: [{ id: "grand", label: { fr: "Grand", en: "Large" }, dims: { fr: "90 × 120 cm", en: "90 × 120 cm" }, price: 1 }] }, "grand")).toBe(120);
    const paper = SEED_PRODUCTS.find((x) => x.category === "papier-peint")!;
    expect(productSide(paper, paper.variants[0].id)).toBeUndefined();
    expect(studioSide(pieceFromQuery("wood", new URLSearchParams("w=240&h=250")))).toBe(250);
    expect(studioSide(pieceFromQuery("wallpaper", new URLSearchParams("area=20")))).toBeUndefined();
  });

  it("works the size out on the server, whatever the browser sends", () => {
    const line: CartLine = { id: "x", kind: "custom", config: { type: "mirror", query: "s=rect&w=80&h=160&f=none" }, title: "t", detail: "d", qty: 1, unit: 1, estimate: true, madeToOrder: true, fragile: true, side: 10 };
    const priced = priceLine(line, SEED_PRODUCTS, s)!;
    expect(priced.side).toBe(160);
    const t = totals([priced], "oujda", s);
    expect(t.delivery).toBe(Math.round(priced.unit * 0.01) * 10);
    expect(t.total).toBe(t.subtotal + t.delivery);
  });
});

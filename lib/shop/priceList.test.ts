// The owner's price list of 2026-12-30 (CON-167), as he said it. A failure here means a customer would see a wrong price.
import { describe, expect, it } from "vitest";
import { START, addItem, choose, findSpot, itemsOf, madeCode, offered, panelForTv, place, readMade, startWall, tvBox, wallText, type Wall } from "@/lib/boiserie";
import { layout } from "@/lib/boiserie/layout";
import { DEFAULT_SPEC } from "@/lib/mirror";
import { packOf } from "./packs";
import { bouclePrice, cladPrice, drawerPrice, glassPrice, mirrorEstimate, mirrorPrice, nichePrice, priceFor, wallPrice } from "./pricing";
import { SEED_PRODUCTS } from "./seed";

const go = (patch: Partial<Wall>, from: Wall = START) => choose(from, patch).wall;
const line = (w: Wall, id: string) => wallPrice(w).lines.find((l) => l.id === id)?.amount;

describe("the owner's price list", () => {
  it("prices mirrors by the m², 500 plain and 650 lit, never for less than 1 m²", () => {
    expect([mirrorPrice(100, 200), mirrorPrice(100, 200, true)]).toEqual([1000, 1300]);
    expect([mirrorPrice(60, 60), mirrorPrice(60, 60, true)]).toEqual([500, 650]);
    const spec = { ...DEFAULT_SPEC, width: 100, height: 150, shape: "organic" as const, frame: "brass" as const, led: "none" as const };
    expect(mirrorEstimate(spec)).toMatchObject({ price: 750, low: 750, high: 750 });
    expect(mirrorEstimate({ ...spec, frame: "silver", led: "back" }).price).toBe(980); // 975, to the nearest 10
  });
  it("prices a salon mirror with its logo and a bouclé mirror as he wrote them", () => {
    const price = (slug: string, variant: string, choices: Record<string, string>) => priceFor({ from: "product", product: SEED_PRODUCTS.find((p) => p.slug === slug)!, variant, choices }).unit;
    // his example: 1,60 m × 0,70 m × 650 DH + 300 DH for the logo + 200 DH for the outline = 1 228 DH, to the nearest 10
    expect(price("miroir-logo-capsule", "70x160", { light: "warm" })).toBe(1230);
    expect(price("miroir-salon-logo", "70x160", { light: "warm", outline: "yes" })).toBe(1230);
    expect(price("miroir-salon-logo", "70x160", { light: "warm", outline: "no" })).toBe(1030);
    // 1 000 DH the m², 1 150 with its light, and at least 1 m²
    expect([bouclePrice(100, 200), bouclePrice(100, 200, true), bouclePrice(60, 160)]).toEqual([2000, 2300, 1000]);
    expect(price("miroir-boucle-vague", "80x180-led", { fabric: "rose" })).toBe(1660);
  });
  it("prices a clad wall by its width, work included", () => {
    expect([80, 149, 150].map((w) => cladPrice(w, 280))).toEqual([1350, 1350, 1350]);
    expect([155, 160, 299].map((w) => cladPrice(w, 280))).toEqual([1450, 1450, 1450]);
    expect([300, 400, 450].map((w) => cladPrice(w, 280))).toEqual([2450, 2450, 3450]);
  });
  it("prices a glass by steps, from the first centimetre over", () => {
    expect([50, 100, 101, 200, 201].map((cm) => glassPrice(cm))).toEqual([500, 500, 700, 700, 1200]);
  });
  it("prices a drawer and a niche", () => {
    expect([drawerPrice(100), drawerPrice(50), drawerPrice(150)]).toEqual([800, 800, 1200]);
    expect([nichePrice(30, 100), nichePrice(100, 30), nichePrice(30, 200), nichePrice(30, 30)]).toEqual([400, 400, 800, 200]);
  });
  it("adds 200 for the light of a wall, however many strips, and 200 for each lit niche", () => {
    const bare = go({ work: "mur", width: 200, storage: [], light: [] });
    expect(wallPrice(bare).total).toBe(1450);
    expect(wallPrice(go({ light: ["top"] }, bare)).total).toBe(1650);
    expect(wallPrice(go({ light: ["top", "edge", "slats", "floor"] }, bare)).total).toBe(1650);
    const niche = go({ storage: ["niches"], items: addItem(bare, [], "niche")! }, bare);
    expect(line(niche, "nicheLed")).toBeUndefined();
    expect(line(go({ items: niche.items!.map((i) => ({ ...i, led: true, glass: true })) }, niche), "nicheLed")).toBe(200);
    expect(line(go({ items: niche.items!.map((i) => ({ ...i, glass: true })) }, niche), "glass")).toBe(500);
  });
  it("gives no price for what the list does not cover", () => {
    expect(wallPrice(go({ work: "cuisine" })).ask).toEqual(["piece"]);
    expect(wallPrice(go({ work: "tv", panel: "geo" })).ask).toEqual(["piece"]);
    expect(wallPrice(go({ work: "tv", storage: ["shelves"] })).ask).toEqual(["shelves"]);
    expect(priceFor({ from: "studio", spec: { kind: "wood", style: "slats", wood: "walnut", width: 200, height: 250, led: false, made: madeCode(go({ work: "tv", storage: ["shelves"], width: 200, height: 250 })) } }).unit).toBe(0);
  });
  it("sells every set for less than its pieces", () => {
    const sets = SEED_PRODUCTS.flatMap((p) => p.variants.flatMap((v) => { const pack = packOf(p, v.id); return pack ? [{ p, v, pack }] : []; }));
    expect(new Set(sets.map((x) => x.p.slug)).size).toBe(4);
    for (const { p, v, pack } of sets) if (pack.lines.length > 3) expect(v.price, `${p.slug} ${v.id}`).toBeLessThan(pack.apart);
      else expect(v.price, `${p.slug} ${v.id}`).toBe(pack.apart);
    expect(SEED_PRODUCTS.find((p) => p.slug === "entree-lune")!.variants.map((v) => v.price)).toEqual([2700, 2700, 2800]);
  });
  it("never gives away more than 300 DH, so the 450 of work on the wall is not spent on the discount", () => {
    const big = go({ work: "mur", width: 600, storage: ["niches"] });
    const items = [1, 2, 3].reduce((list) => addItem(big, list, "niche")!, [] as NonNullable<typeof big.items>);
    expect(line(go({ items }, big), "set")).toBe(-300);
  });
  it("offers no door, no soft-close runner and no push opening, and drops them from an old link", () => {
    for (const s of ["doors", "slides", "glass", "mirrored", "soft"] as const) expect(offered("storage")).not.toContain(s);
    expect(offered("opening")).not.toContain("push");
    expect(go({ work: "tv", storage: ["doors", "drawers", "soft"], opening: "push" })).toMatchObject({ storage: ["drawers"], opening: "groove" });
  });
});

describe("the panel follows the television", () => {
  it("leaves 15 to 20 cm on each side, whatever the size", () => {
    for (let inches = 32; inches <= 100; inches++) {
      const side = (panelForTv(inches) - tvBox(inches).w) / 2;
      expect(side, `${inches} inches`).toBeGreaterThanOrEqual(15);
      expect(side, `${inches} inches`).toBeLessThanOrEqual(20);
    }
  });
  it("resizes with it, keeps a width chosen by hand, and is never too narrow", () => {
    const w = go({ work: "tv" });
    expect([w.tv, w.width]).toEqual([55, 160]);
    expect(go({ tv: 35 }, w).width).toBe(115);
    expect(go({ tv: 75 }, w).width).toBe(205);
    expect(go({ width: 300 }, w)).toMatchObject({ tv: 55, width: 300 });
    expect(go({ width: 100 }, w).width).toBe(155);
    expect(go({ work: "mur" }, w).tv).toBeNull();
  });
});

describe("niches and drawers placed by hand", () => {
  const tv = go({ work: "tv", width: 300 });
  it("snap to the grid, stay on the wood and never cover the screen", () => {
    const wall = go({ items: addItem(tv, itemsOf(tv), "niche")! }, tv), i = wall.items!.findIndex((x) => x.kind === "niche");
    expect(place(wall, wall.items!, i, { x: 12, y: 93 })![i]).toMatchObject({ x: 10, y: 95 });
    expect(place(wall, wall.items!, i, { x: 900, y: -40 })![i]).toMatchObject({ x: 270, y: 0 });
    expect(place(wall, wall.items!, i, { x: 140, y: 100 })).toBeNull();
    expect(place(wall, wall.items!, i, { x: 0, y: 90, w: 60, h: 120 })![i]).toMatchObject({ w: 60, h: 120 });
  });
  it("are drawn where they are, and travel in the link", () => {
    const items = [{ kind: "niche" as const, x: 10, y: 95, w: 40, h: 80, led: true, glass: true }, { kind: "drawer" as const, x: 100, y: 20, w: 100, h: 22, led: false, glass: false }];
    const wall = go({ items }, tv), back = readMade(madeCode(wall), wall.width, wall.height)!;
    expect(back.items).toEqual(items);
    expect([back.tv, back.width]).toEqual([55, 300]);
    expect(layout(wall).bays).toMatchObject([{ x: 10, y: 95, w: 40, h: 80, lit: true, glass: true }]);
    expect(layout(wall).fronts).toHaveLength(1);
    expect(wallText(wall, "fr")).toMatch(/télé 55 pouces.*niche 40 × 80 cm avec LED \+ vitre \(à 10 cm du bord gauche, 95 cm du sol\)/);
  });
  it("find another place when the wall changes, and go with their storage", () => {
    const wall = go({ items: [{ kind: "niche", x: 260, y: 90, w: 30, h: 100, led: false, glass: false }] }, tv);
    const narrow = go({ width: 200 }, wall);
    expect(narrow.items![0].x + narrow.items![0].w).toBeLessThanOrEqual(200);
    expect(go({ storage: [] }, wall).items).toEqual([]);
    expect(go({ storage: ["niches", "drawers"] }, wall).items!.map((i) => i.kind).sort()).toEqual(["drawer", "niche"]);
    expect(go({ items: [] }, wall).storage).not.toContain("niches");
  });
  it("say when the wall is full, and an older link still reads as before", () => {
    expect(findSpot(go({ width: 100, height: 200 }, tv), [], { kind: "niche", x: 0, y: 0, w: 200, h: 240, led: false, glass: false })).toBeNull();
    const old = readMade("tv.salon.slats.veneer.walnut.standard.groove.drawers_soft.top_under.1", 320, 250)!;
    expect([old.tv, old.items, old.width]).toEqual([null, null, 320]);
    expect(startWall().items).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_RATES, type Rates } from "./pricing";
import { FAMILIES, RATE_FIELDS, diffRates, round10, scaleFamily } from "./rateEdit";

// The owner's rules (CON-78, approved 2026-12-09):
//  1. a new price is rounded to the nearest 10 MAD
//  2. a % change multiplies only the family's MAD rates; percentage surcharges stay as they are

describe("round10", () => {
  it("rounds to the nearest 10, halves up", () => {
    expect(round10(997.5)).toBe(1000);
    expect(round10(1004)).toBe(1000);
    expect(round10(1005)).toBe(1010);
    expect(round10(284)).toBe(280);
  });
});

describe("scaleFamily", () => {
  it("raises every MAD rate of the family by the percentage, rounded to 10", () => {
    const r = scaleFamily(DEFAULT_RATES, "mirror", 5);
    expect(r.mirror.glassM2.clear).toBe(1000); // 997.5
    expect(r.mirror.glassM2.bronze).toBe(1260); // 1260
    expect(r.mirror.frameM.brass).toBe(340); // 336
    expect(r.mirror.ledBase).toBe(400); // 399
    expect(r.mirror.min).toBe(470); // 472.5
  });

  it("lowers a family too", () => {
    const r = scaleFamily(DEFAULT_RATES, "neon", -10);
    expect(r.neon.base).toBe(410); // 405
    expect(r.neon.tubeM).toBe(260); // 261
    expect(r.neon.min).toBe(620); // 621
  });

  it("leaves the percentage surcharges and multipliers alone", () => {
    const r = scaleFamily(DEFAULT_RATES, "mirror", 20);
    expect(r.mirror.bevelPct).toBe(DEFAULT_RATES.mirror.bevelPct);
    expect(r.mirror.thickness).toEqual(DEFAULT_RATES.mirror.thickness);
    expect(r.mirror.shapeExtra).toEqual(DEFAULT_RATES.mirror.shapeExtra);
    const n = scaleFamily(DEFAULT_RATES, "neon", 20);
    expect(n.neon.rgbPct).toBe(DEFAULT_RATES.neon.rgbPct);
    expect(n.neon.outdoorPct).toBe(DEFAULT_RATES.neon.outdoorPct);
    const w = scaleFamily(DEFAULT_RATES, "wood", 20);
    expect(w.wood.walnutPct).toBe(DEFAULT_RATES.wood.walnutPct);
  });

  it("touches no other family and not the spread", () => {
    const r = scaleFamily(DEFAULT_RATES, "art", 30);
    expect(r.mirror).toEqual(DEFAULT_RATES.mirror);
    expect(r.neon).toEqual(DEFAULT_RATES.neon);
    expect(r.wood).toEqual(DEFAULT_RATES.wood);
    expect(r.wallpaper).toEqual(DEFAULT_RATES.wallpaper);
    expect(r.spread).toBe(DEFAULT_RATES.spread);
    expect(r.art.printM2).toBe(1950);
  });

  it("keeps a free option free, and never rounds a paid one down to zero", () => {
    const r = scaleFamily(DEFAULT_RATES, "mirror", -50);
    expect(r.mirror.frameM.none).toBe(0);
    const tiny = structuredClone(DEFAULT_RATES) as Rates;
    tiny.wallpaper.hangingM2 = 12;
    expect(scaleFamily(tiny, "wallpaper", -90).wallpaper.hangingM2).toBe(5);
  });

  it("rounds a small rate (under 100) to the nearest 5, so +3 % on 45 DH/m² is not +11 %", () => {
    // owner's rule is 10 MAD; for rates under 100 a step of 10 would be a 10 % move on its own (ADR 0008)
    const r = scaleFamily(DEFAULT_RATES, "wallpaper", 3);
    expect(r.wallpaper.hangingM2).toBe(45); // 46.35
    expect(r.wallpaper.stockM2).toBe(75); // 77.25
    expect(r.wallpaper.customM2).toBe(140); // 144.2, over 100: nearest 10
    expect(scaleFamily(DEFAULT_RATES, "wallpaper", 10).wallpaper.hangingM2).toBe(50); // 49.5
  });

  it("does not change its input", () => {
    const before = structuredClone(DEFAULT_RATES);
    scaleFamily(DEFAULT_RATES, "wood", 15);
    expect(DEFAULT_RATES).toEqual(before);
  });

  it("refuses a change that is not a number, or that would take prices to zero or below", () => {
    for (const bad of [NaN, Infinity, -100, -250]) expect(() => scaleFamily(DEFAULT_RATES, "mirror", bad)).toThrow(RangeError);
  });

  it("a zero change is the identity (every rate already on the 10 grid stays; others are not touched)", () => {
    expect(scaleFamily(DEFAULT_RATES, "mirror", 0)).toEqual(DEFAULT_RATES);
  });
});

describe("RATE_FIELDS", () => {
  const leaves = (o: unknown, p: string[] = []): string[] =>
    typeof o === "number" ? [p.join(".")] : Object.entries(o as object).flatMap(([k, v]) => leaves(v, [...p, k]));

  it("describes every rate, once, so a rate added to DEFAULT_RATES cannot be forgotten", () => {
    expect(RATE_FIELDS.map((f) => f.path).sort()).toEqual(leaves(DEFAULT_RATES).sort());
  });

  it("gives each rate a plain label in French and English and a unit", () => {
    for (const f of RATE_FIELDS) {
      expect(f.label.fr.length).toBeGreaterThan(2);
      expect(f.label.en.length).toBeGreaterThan(2);
      expect(["dhM2", "dhM", "dh", "pct", "factor"]).toContain(f.unit);
    }
  });

  it("puts each rate in one family", () => {
    for (const f of RATE_FIELDS) expect([...FAMILIES, "general"]).toContain(f.family);
  });

  it("marks exactly the MAD rates as the ones a percentage change moves", () => {
    for (const f of RATE_FIELDS) expect(f.scales).toBe(["dhM2", "dhM", "dh"].includes(f.unit));
  });
});

describe("diffRates", () => {
  it("lists what changed, with old and new values", () => {
    const next = scaleFamily(DEFAULT_RATES, "neon", 10);
    const d = diffRates(DEFAULT_RATES, next);
    expect(d.map((x) => x.path)).toEqual(["neon.base", "neon.tubeM", "neon.min"]);
    expect(d[0]).toEqual({ path: "neon.base", from: 450, to: 500 });
  });
  it("is empty when nothing changed", () => {
    expect(diffRates(DEFAULT_RATES, structuredClone(DEFAULT_RATES))).toEqual([]);
  });
});

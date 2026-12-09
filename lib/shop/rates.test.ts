import { describe, expect, it } from "vitest";
import { DEFAULT_RATES } from "./pricing";
import { parseRates } from "./settings";

// the rates the owner types in Réglages boutique: a bad one is refused and named,
// never saved and never swapped silently for a default test price (CON-77)
const json = (v: unknown) => JSON.stringify(v);
const withRate = (path: string[], value: unknown) => {
  const r = structuredClone(DEFAULT_RATES) as unknown as Record<string, unknown>;
  let o = r;
  for (const k of path.slice(0, -1)) o = o[k] as Record<string, unknown>;
  o[path.at(-1)!] = value;
  return r;
};

describe("parseRates", () => {
  it("takes a full, correct set as it is", () => {
    expect(parseRates(json(DEFAULT_RATES))).toEqual({ ok: true, rates: DEFAULT_RATES });
    const own = withRate(["mirror", "glassM2", "clear"], 1100);
    expect(parseRates(json(own))).toEqual({ ok: true, rates: own });
  });

  it("accepts zero (a frame with no frame costs nothing)", () => {
    expect(parseRates(json(withRate(["mirror", "frameM", "oak"], 0))).ok).toBe(true);
  });

  it("refuses text that is not JSON", () => {
    expect(parseRates("{ mirror: ")).toEqual({ ok: false, field: null });
  });

  it("refuses a number typed as text and names it", () => {
    expect(parseRates(json(withRate(["mirror", "glassM2", "clear"], "1100")))).toEqual({ ok: false, field: "mirror.glassM2.clear" });
  });

  it("refuses a negative number and names it", () => {
    expect(parseRates(json(withRate(["neon", "tubeM"], -290)))).toEqual({ ok: false, field: "neon.tubeM" });
    expect(parseRates(json(withRate(["spread"], -0.1)))).toEqual({ ok: false, field: "spread" });
  });

  it("refuses a misspelled key and names it", () => {
    const r = withRate(["art"], { ...DEFAULT_RATES.art, printM2: undefined, prinM2: 1500 });
    const res = parseRates(json(r));
    expect(res.ok).toBe(false);
    expect(["art.prinM2", "art.printM2"]).toContain(!res.ok && res.field);
  });

  it("refuses an unknown key", () => {
    expect(parseRates(json({ ...DEFAULT_RATES, glas: 3 }))).toEqual({ ok: false, field: "glas" });
  });

  it("refuses a missing rate, so nothing falls back to a test price", () => {
    const { min: _min, ...wood } = DEFAULT_RATES.wood;
    expect(parseRates(json({ ...DEFAULT_RATES, wood }))).toEqual({ ok: false, field: "wood.min" });
    expect(parseRates("{}").ok).toBe(false);
  });

  it("refuses a group that is not an object", () => {
    expect(parseRates(json({ ...DEFAULT_RATES, neon: 450 }))).toEqual({ ok: false, field: "neon" });
    expect(parseRates(json([DEFAULT_RATES])).ok).toBe(false);
    expect(parseRates("null").ok).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_RATES, priceFor } from "./pricing";
import { EXAMPLES, priceExamples } from "./rateExamples";
import { scaleFamily } from "./rateEdit";

describe("priceExamples", () => {
  it("prices every example with priceFor, before and after, never with its own formula", () => {
    const after = scaleFamily(DEFAULT_RATES, "mirror", 10);
    for (const r of priceExamples(DEFAULT_RATES, after)) {
      const e = EXAMPLES.find((x) => x.id === r.id)!;
      expect(r.before).toBe(priceFor(e.config, DEFAULT_RATES).unit);
      expect(r.after).toBe(priceFor(e.config, after).unit);
    }
  });

  it("an example of the family that was raised costs more; the others do not move", () => {
    const after = scaleFamily(DEFAULT_RATES, "neon", 20);
    const out = priceExamples(DEFAULT_RATES, after);
    for (const r of out) expect(r.after > r.before).toBe(r.family === "neon");
    for (const r of out) if (r.family !== "neon") expect(r.after).toBe(r.before);
  });

  it("has at least two examples for each family, with a label in both languages", () => {
    for (const f of ["mirror", "neon", "art", "wood", "wallpaper"]) expect(EXAMPLES.filter((e) => e.family === f).length).toBeGreaterThanOrEqual(2);
    for (const e of EXAMPLES) { expect(e.label.fr).toBeTruthy(); expect(e.label.en).toBeTruthy(); }
  });
});

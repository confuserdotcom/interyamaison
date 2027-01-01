import { describe, expect, it } from "vitest";
import { decimal } from "./decimal";

describe("decimal", () => {
  it("writes what Intl.NumberFormat writes, in both languages", () => {
    for (const lang of ["fr", "en"]) for (const [max, min] of [[1, 0], [2, 0], [1, 1], [2, 2]]) {
      const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: max, minimumFractionDigits: min });
      for (let i = 0; i < 4000; i++) {
        const n = i % 3 === 0 ? i / 8 : i % 3 === 1 ? i * 1.005 : i * 173.37;
        if (decimal(n, lang, max, min) !== nf.format(n)) throw new Error(`${lang} ${n}: ${decimal(n, lang, max, min)} for ${nf.format(n)}`);
      }
      expect(decimal(-2.25, lang, max, min)).toBe(nf.format(-2.25));
    }
  });
});

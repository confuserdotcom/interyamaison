import { describe, expect, it } from "vitest";
import { BUSINESS } from "./business";
import { LEGAL_UPDATED, legalDocIds, legalDocs } from "./legal";
import { locales } from "./site";

describe("legal pages", () => {
  it("exist in every language with the same sections", () => {
    for (const id of legalDocIds) {
      const counts = locales.map((l) => legalDocs[l][id].sections.map((s) => s.p.length));
      for (const c of counts) expect(c).toEqual(counts[0]);
    }
  });

  it("have no empty text and no leftover placeholders", () => {
    for (const l of locales) {
      for (const id of legalDocIds) {
        const d = legalDocs[l][id];
        const text = [d.title, d.description, d.h1, d.lede, ...d.sections.flatMap((s) => [s.h, ...s.p])];
        for (const t of text) {
          expect(t.trim()).not.toBe("");
          expect(t).not.toMatch(/null|undefined|TODO|XXX|à compléter|\[.*\]/i);
        }
      }
    }
  });

  it("give the real contact details", () => {
    for (const l of locales) {
      const notice = JSON.stringify(legalDocs[l]["mentions-legales"]);
      expect(notice).toContain(BUSINESS.email);
      for (const n of BUSINESS.phones) expect(notice).toContain(n);
      if (BUSINESS.street) expect(notice).toContain(BUSINESS.street);
    }
  });

  it("carry a valid update date", () => {
    expect(Number.isNaN(Date.parse(LEGAL_UPDATED))).toBe(false);
  });
});

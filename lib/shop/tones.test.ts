import { describe, expect, it } from "vitest";
import { tonesOf } from "./tones";

const f = (id: string, fr: string, en: string) => ({ id, label: { fr, en }, swatch: "#000" });

describe("the colours the catalogue filters by", () => {
  it("reads each finish the atelier names", () => {
    expect(tonesOf({ finishes: [f("brass", "Laiton brossé", "Brushed brass"), f("oak", "Chêne clair", "Light oak"), f("walnut", "Noyer", "Walnut"), f("black", "Noir mat", "Matt black")] })).toEqual(["laiton", "bois-clair", "bois-fonce", "noir"]);
    expect(tonesOf({ finishes: [f("natural", "Bois naturel", "Natural wood"), f("white", "Blanc", "White")] })).toEqual(["bois-clair", "blanc"]);
    expect(tonesOf({ finishes: [f("terracotta", "Terre cuite", "Terracotta"), f("sage", "Sauge", "Sage")] })).toEqual(["couleur"]);
  });
  it("a light's tone is not a colour of the piece, and a piece without finishes has none", () => {
    expect(tonesOf({ finishes: [f("warm", "LED blanc chaud", "Warm white LED")] })).toEqual([]);
    expect(tonesOf({})).toEqual([]);
  });
});

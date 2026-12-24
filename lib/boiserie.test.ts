import { describe, expect, it } from "vitest";
import { START, WIDTHS, dressUrl, readShape, readWood, shapeOf, wallText, withWork, works } from "./boiserie";

describe("a wood wall composed on the page", () => {
  it("says the whole wall in one sentence", () => {
    expect(wallText(START, "fr")).toBe("Bonjour Interya ! Je voudrais un prix pour ce mur en bois : Entrée, 200 cm de large, tasseaux, noyer, miroir rond, console suspendue.");
    expect(wallText({ ...START, mirror: "none", unit: false }, "en")).toContain("no mirror, no furniture.");
  });
  it("names the mirrors already in the order", () => {
    expect(wallText(START, "fr", ["Lune (Ø 80 cm)"])).toMatch(/J’ai déjà choisi : Lune \(Ø 80 cm\)\.$/);
  });
  it("never promises a mirror on a TV wall", () => {
    expect(wallText(withWork(START, "tv"), "fr")).not.toMatch(/miroir/);
  });
  it("keeps the choices and gives a width that fits when the kind of wall changes", () => {
    const tv = withWork({ ...START, wood: "oak" }, "tv");
    expect(tv.wood).toBe("oak");
    for (const k of works) {
      const w = withWork(tv, k).width;
      expect(w).toBeGreaterThanOrEqual(WIDTHS[k].min);
      expect(w).toBeLessThanOrEqual(WIDTHS[k].max);
    }
  });
  it("finds the shape of a mirror sold in the shop", () => {
    const q = (query: string) => shapeOf({ config: { type: "mirror", query } });
    expect(q("s=round&w=80")).toBe("round");
    expect(q("s=wavy")).toBe("organic");
    expect(shapeOf({})).toBe("round");
  });
  it("carries the shape in the address and refuses anything else", () => {
    expect(dressUrl("fr", "arch")).toBe("/fr?miroir=arch#entree");
    expect(readShape("arch")).toBe("arch");
    expect(readShape("<script>")).toBeNull();
    expect([readWood("oak"), readWood("pine")]).toEqual(["oak", null]);
  });
});

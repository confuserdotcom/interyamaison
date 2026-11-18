import { describe, expect, test } from "vitest";
import { DEFAULT_SPEC, normalize } from "@/lib/mirror";
import { designLink, designPicture, designRows } from "./design";

describe("a saved design in the admin", () => {
  const spec = normalize({ ...DEFAULT_SPEC, shape: "round", width: 70, height: 70, frame: "none", led: "none", qty: 2 });

  test("reads in the configurator's own words", () => {
    const rows = Object.fromEntries(designRows(spec));
    expect(rows["Forme"]).toBe("Ronde");
    expect(rows["Dimensions"]).toBe("70 cm de diamètre");
    expect(rows["Cadre"]).toBe("Sans cadre");
  });

  test("its picture keeps the real proportions and fits the box", () => {
    const tall = designPicture(normalize({ ...DEFAULT_SPEC, shape: "rect", width: 50, height: 150 }));
    const nums = tall.outer.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    expect(h / w).toBeGreaterThan(2.6);
    expect(Math.max(...ys)).toBeLessThanOrEqual(280);
    expect(designPicture(spec).glow).toBeNull();
    expect(designPicture(spec).framed).toBe(false);
  });

  test("opens again in the configurator", () => {
    expect(designLink("s=round&w=70")).toMatch(/\/fr\/configurateur\?s=round&w=70$/);
  });
});

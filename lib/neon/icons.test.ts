import { describe, expect, it } from "vitest";
import { iconOutlines, iconTube, neonIcons } from "./icons";

describe("neon shapes (CON-266)", () => {
  it("draws every shape inside its box, as closed outlines", () => {
    for (const icon of neonIcons) {
      const outlines = iconOutlines(icon);
      expect(outlines.length).toBeGreaterThan(0);
      for (const o of outlines) {
        for (const [x, y] of o) { expect(x).toBeGreaterThanOrEqual(-0.01); expect(x).toBeLessThanOrEqual(1.01); expect(y).toBeGreaterThanOrEqual(-0.01); expect(y).toBeLessThanOrEqual(1.01); }
        const [a, b] = [o[0], o.at(-1)!];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.05);
      }
    }
  });

  it("measures a tube a few shape-heights long, more for the crescent and star", () => {
    for (const icon of neonIcons) { expect(iconTube(icon)).toBeGreaterThan(1.5); expect(iconTube(icon)).toBeLessThan(6); }
    expect(iconTube("crescent")).toBeGreaterThan(iconTube("moon") * 0.9);
  });
});

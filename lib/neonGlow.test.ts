import { describe, expect, it } from "vitest";
import { wallGlow } from "./neonGlow";

describe("wallGlow", () => {
  const g = wallGlow([[[-0.3, 0], [0.3, 0]]], 2, 1.4);
  const at = (x: number, y: number) => g.data[Math.floor((0.5 - y / 1.4) * g.h) * g.w + Math.floor((x / 2 + 0.5) * g.w)];
  it("is brightest behind the tube and falls off evenly above and below", () => {
    expect(at(0, 0)).toBeGreaterThan(0.5);
    expect(Math.max(...g.data)).toBeLessThanOrEqual(1);
    expect(at(0, 0)).toBeGreaterThan(at(0, 0.1));
    expect(at(0, 0.1)).toBeGreaterThan(at(0, 0.25));
    expect(at(0, 0.25)).toBeGreaterThan(0.01);
    expect(Math.abs(at(0, 0.1) - at(0, -0.1))).toBeLessThan(0.06);
  });
  it("is dark at the edge of the grid, so the wall shows no frame", () => {
    for (let x = 0; x < g.w; x++) { expect(g.data[x]).toBe(0); expect(g.data[(g.h - 1) * g.w + x]).toBe(0); }
  });
});

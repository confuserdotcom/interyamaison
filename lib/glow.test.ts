import { describe, expect, it } from "vitest";
import { GLOW_INSIDE, GLOW_REACH, glowAt, glowBand } from "./glow";
import { area, offset, outline } from "./mirror";

describe("glowAt", () => {
  it("is full behind the mirror and at its edge, gone at the reach", () => {
    expect(glowAt(-0.02)).toBe(1);
    expect(glowAt(0)).toBe(1);
    expect(glowAt(GLOW_REACH)).toBe(0);
    expect(glowAt(GLOW_REACH + 0.1)).toBe(0);
  });
  it("only ever fades going outwards", () => {
    let last = 1;
    for (let d = 0; d <= GLOW_REACH; d += 0.005) {
      const g = glowAt(d);
      expect(g).toBeLessThanOrEqual(last);
      last = g;
    }
  });
  it("falls off fast near the edge: half gone within the first fifth of the reach", () => {
    expect(glowAt(GLOW_REACH / 5)).toBeLessThan(0.5);
    expect(glowAt(GLOW_REACH / 2)).toBeGreaterThan(0);
  });
});

describe("glowBand", () => {
  const o = outline("arch", 80, 160);
  const g = glowBand(o, 10);
  it("starts hidden behind the mirror and ends at the reach", () => {
    expect(g.ds[0]).toBeCloseTo(-GLOW_INSIDE);
    expect(g.ds[g.ds.length - 1]).toBeCloseTo(GLOW_REACH);
  });
  it("has a vertex per outline point per ring and closes every ring", () => {
    expect(g.positions.length).toBe(10 * o.length * 3);
    expect(g.strength.length).toBe(10 * o.length);
    expect(g.index.length).toBe(9 * o.length * 6);
    expect(Math.max(...g.index)).toBe(10 * o.length - 1);
  });
  it("follows the shape: the outer ring is the outline grown by the reach", () => {
    const n = o.length;
    const outer = Array.from({ length: n }, (_, i) => [g.positions[(9 * n + i) * 3], g.positions[(9 * n + i) * 3 + 1]] as [number, number]);
    expect(area(outer)).toBeCloseTo(area(offset(o, GLOW_REACH)), 6);
  });
  it("is strongest inside and nothing on the outer ring", () => {
    const n = o.length;
    expect(g.strength[0]).toBe(1);
    expect(g.strength[9 * n]).toBe(0);
  });
});

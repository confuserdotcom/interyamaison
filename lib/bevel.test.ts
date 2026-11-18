import { describe, expect, it } from "vitest";
import { BEVEL_DROP, BEVEL_WIDTH, bevelStrip } from "./bevel";
import { area, outline } from "./mirror";
import { shapeIds } from "./site";

/** z of the normal of triangle (a, b, c) */
function normalZ(p: Float32Array, a: number, b: number, c: number) {
  const ax = p[b * 3] - p[a * 3], ay = p[b * 3 + 1] - p[a * 3 + 1];
  const bx = p[c * 3] - p[a * 3], by = p[c * 3 + 1] - p[a * 3 + 1];
  return ax * by - ay * bx;
}

describe("bevelStrip", () => {
  for (const shape of shapeIds) {
    it(`${shape}: a closed strip, every triangle facing out of the glass`, () => {
      const o = outline(shape, 80, 120);
      const { positions, index, inner } = bevelStrip(o);
      expect(positions.length).toBe(o.length * 2 * 3);
      expect(index.length).toBe(o.length * 6);
      for (let t = 0; t < index.length; t += 3) expect(normalZ(positions, index[t], index[t + 1], index[t + 2])).toBeGreaterThanOrEqual(0);
      // the flat face shrinks by about the bevel width all round
      expect(area(inner)).toBeLessThan(area(o));
      expect(area(inner)).toBeGreaterThan(area(o) * 0.85);
    });
  }

  it("works whichever way the outline runs", () => {
    const o = outline("rect", 60, 60);
    const back = [...o].reverse();
    const { positions, index } = bevelStrip(back);
    for (let t = 0; t < index.length; t += 3) expect(normalZ(positions, index[t], index[t + 1], index[t + 2])).toBeGreaterThanOrEqual(0);
  });

  it("drops from the face to the edge", () => {
    const o = outline("oval", 60, 90);
    const { positions } = bevelStrip(o);
    const n = o.length;
    for (let i = 0; i < n; i++) {
      expect(positions[i * 3 + 2]).toBeCloseTo(-BEVEL_DROP);
      expect(positions[(n + i) * 3 + 2]).toBe(0);
    }
    expect(BEVEL_WIDTH).toBeGreaterThan(BEVEL_DROP);
  });
});

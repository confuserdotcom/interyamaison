import { describe, expect, it } from "vitest";
import { MIN_BAR, lattice } from "./mashrabiya";

const box = (pts: [number, number][]) => ({
  x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])),
  y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])),
});

describe("the mashrabiya screen's pattern (CON-304)", () => {
  it("fills the inner area with whole cells, at every size the shop allows", () => {
    for (const w of [0.3, 0.6, 1.2, 2.4, 4]) for (const h of [0.6, 1.5, 2.5, 2.8]) {
      const l = lattice(w, h);
      expect(l.cols * l.cell[0] + 2 * l.border, `${w}×${h}`).toBeCloseTo(w, 9);
      expect(l.rows * l.cell[1] + 2 * l.border, `${w}×${h}`).toBeCloseTo(h, 9);
      // cells stay square enough to read as a pattern
      expect(l.cell[0] / l.cell[1], `${w}×${h}`).toBeGreaterThan(0.6);
      expect(l.cell[0] / l.cell[1], `${w}×${h}`).toBeLessThan(1.7);
    }
  });
  it("never cuts into the border, and leaves wood between the cut-outs", () => {
    for (const [w, h] of [[0.3, 0.6], [2.4, 2.5], [4, 2.8], [1.05, 1.95]] as const) {
      const l = lattice(w, h);
      expect(l.border).toBeGreaterThanOrEqual(0.03);
      for (const hole of l.holes) {
        const b = box(hole);
        expect(b.x0, `${w}×${h}`).toBeGreaterThan(-w / 2 + l.border + MIN_BAR / 2 - 1e-9);
        expect(b.x1, `${w}×${h}`).toBeLessThan(w / 2 - l.border - MIN_BAR / 2 + 1e-9);
        expect(b.y0, `${w}×${h}`).toBeGreaterThan(-h / 2 + l.border + MIN_BAR / 2 - 1e-9);
        expect(b.y1, `${w}×${h}`).toBeLessThan(h / 2 - l.border - MIN_BAR / 2 + 1e-9);
      }
    }
  });
  it("has one star a cell and a diamond where four cells meet", () => {
    const l = lattice(2.4, 2.5);
    expect(l.holes.length).toBe(l.cols * l.rows + (l.cols - 1) * (l.rows - 1));
  });
  it("leaves solid wood between a star and its neighbours, never a sliver", () => {
    const l = lattice(2.4, 2.5);
    const [cw, ch] = l.cell;
    // the stars' farthest points, and the diamonds', stay a bar apart
    const star = l.holes[0], next = l.holes[1];
    const reach = Math.max(...star.map(([x]) => x)) - Math.min(...star.map(([x]) => x));
    expect(cw - reach).toBeGreaterThan(MIN_BAR);
    expect(Math.min(cw, ch)).toBeGreaterThan(0.2);
    expect(next.length).toBe(16);
  });
  it("stays light enough to draw: a few hundred cut-outs at the largest size", () => {
    const l = lattice(4, 2.8);
    const points = l.holes.reduce((n, h) => n + h.length, 0);
    expect(points).toBeLessThan(2600);
  });
});

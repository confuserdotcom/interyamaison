import { describe, expect, it } from "vitest";
import { arch, blob, capsule, ellipse, jitter, mix, rect, resample, spline, sun, wavy, wob } from "./sketch";

describe("closed shapes", () => {
  const shapes = { arch: arch(0, 0, 270, 400), ellipse: ellipse(0, 0, 100, 150), rect: rect(0, 0, 270, 400, 20), blob: blob(0, 0, 100, 150), sun: sun(0, 0, 100), capsule: capsule(0, 0, 270, 400), wavy: wavy(0, 0, 270, 400) };

  it("all carry the same number of points, so any one can morph into any other", () => {
    for (const pts of Object.values(shapes)) expect(pts).toHaveLength(72);
  });

  it("all start at the top centre", () => {
    for (const [name, pts] of Object.entries(shapes)) {
      expect(pts[0][0], name).toBeCloseTo(0, 5);
      expect(pts[0][1], name).toBeLessThan(0);
    }
  });

  it("stay inside their box", () => {
    for (const [x, y] of shapes.arch) {
      expect(Math.abs(x)).toBeLessThanOrEqual(135.001);
      expect(Math.abs(y)).toBeLessThanOrEqual(200.001);
    }
  });
});

describe("resample", () => {
  it("spreads points evenly along the length", () => {
    const pts = resample([[0, 0], [10, 0], [100, 0]], 11);
    expect(pts.map((p) => p[0])).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  });
});

describe("jitter", () => {
  const pts = ellipse(0, 0, 50, 50, 12);
  it("is repeatable for a seed, so server and browser draw the same line", () => {
    expect(wob(pts, 4, 2, true)).toBe(wob(pts, 4, 2, true));
    expect(wob(pts, 4, 2, true)).not.toBe(wob(pts, 5, 2, true));
  });
  it("never moves a point further than its amplitude", () => {
    jitter(pts, 2, 9).forEach(([x, y], i) => {
      expect(Math.abs(x - pts[i][0])).toBeLessThanOrEqual(2);
      expect(Math.abs(y - pts[i][1])).toBeLessThanOrEqual(2);
    });
  });
});

describe("mix and spline", () => {
  it("mix returns the ends at 0 and 1", () => {
    const a = ellipse(0, 0, 10, 10, 8), b = ellipse(5, 5, 20, 30, 8);
    expect(mix(a, b, 0)).toEqual(a);
    mix(a, b, 1).forEach(([x, y], i) => {
      expect(x).toBeCloseTo(b[i][0], 9);
      expect(y).toBeCloseTo(b[i][1], 9);
    });
  });
  it("spline closes closed paths and passes through the first point", () => {
    expect(spline([[0, 0], [10, 0], [10, 10]], true)).toMatch(/^M0 0C.*Z$/);
    expect(spline([[0, 0]])).toBe("");
  });
});

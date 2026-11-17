import { describe, expect, it } from "vitest";
import { DEFAULT_SPEC, LIMITS, area, fromQuery, measure, normalize, offset, outline, perimeter, toQuery } from "./mirror";
import { shapeIds } from "./site";

describe("outline", () => {
  it("fills exactly the requested box, in metres", () => {
    for (const shape of shapeIds) {
      const pts = outline(shape, 80, 160);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      expect(Math.max(...xs) - Math.min(...xs), shape).toBeCloseTo(0.8, 2);
      expect(Math.max(...ys) - Math.min(...ys), shape).toBeCloseTo(1.6, 2);
    }
  });

  it("points up: an arch is round at the top and flat at the bottom", () => {
    const pts = outline("arch", 80, 160);
    const top = pts.filter((p) => p[1] > 0.79), bottom = pts.filter((p) => p[1] < -0.79);
    expect(bottom.length).toBeGreaterThan(top.length);
  });
});

describe("area and perimeter", () => {
  it("match a circle", () => {
    const pts = outline("round", 100, 100);
    expect(area(pts)).toBeCloseTo(Math.PI / 4, 2);
    expect(perimeter(pts)).toBeCloseTo(Math.PI, 2);
  });
  it("match a rectangle, minus its rounded corners", () => {
    const a = area(outline("rect", 100, 200));
    expect(a).toBeGreaterThan(1.99);
    expect(a).toBeLessThanOrEqual(2);
  });
});

describe("offset", () => {
  it("grows a circle by the distance asked", () => {
    const grown = offset(outline("round", 100, 100), 0.1);
    for (const [x, y] of grown) expect(Math.hypot(x, y)).toBeCloseTo(0.6, 3);
  });
  it("shrinks with a negative distance", () => {
    expect(area(offset(outline("oval", 80, 120), -0.02))).toBeLessThan(area(outline("oval", 80, 120)));
  });
});

describe("measure", () => {
  it("weighs a 1 m² sheet of 5 mm glass at 12.5 kg, plus its frame", () => {
    const { glassArea, weightKg } = measure({ ...DEFAULT_SPEC, shape: "rect", width: 100, height: 100, frame: "oak" });
    expect(glassArea).toBeCloseTo(1, 2);
    expect(weightKg).toBeGreaterThan(12.4);
    expect(weightKg).toBeLessThan(16);
  });
  it("is heavier in brass than in oak, and heavier when larger", () => {
    const oak = measure({ ...DEFAULT_SPEC, frame: "oak" }).weightKg;
    expect(measure({ ...DEFAULT_SPEC, frame: "brass" }).weightKg).toBeGreaterThan(oak);
    expect(measure({ ...DEFAULT_SPEC, frame: "oak", width: 120, height: 200 }).weightKg).toBeGreaterThan(oak);
  });
});

describe("normalize", () => {
  it("keeps sizes inside the limits and on the 5 cm step", () => {
    const s = normalize({ ...DEFAULT_SPEC, shape: "rect", width: 999, height: 3 });
    expect(s.width).toBe(LIMITS.width[1]);
    expect(s.height).toBe(LIMITS.height[0]);
    expect(normalize({ ...DEFAULT_SPEC, shape: "rect", width: 83 }).width).toBe(85);
  });
  it("makes round shapes as tall as they are wide", () => {
    expect(normalize({ ...DEFAULT_SPEC, shape: "round", width: 90, height: 40 }).height).toBe(90);
  });
  it("never lets an arch be flatter than its half circle", () => {
    expect(normalize({ ...DEFAULT_SPEC, shape: "arch", width: 120, height: 30 }).height).toBeGreaterThan(60);
  });
});

describe("links", () => {
  it("round-trip a configuration", () => {
    const spec = normalize({ shape: "oval", width: 70, height: 120, frame: "walnut", glass: "bronze", led: true, antifog: true, mount: "floor" });
    expect(fromQuery(new URLSearchParams(toQuery(spec)))).toEqual(spec);
  });
  it("fall back to the default on anything invalid", () => {
    expect(fromQuery(new URLSearchParams("s=<script>&w=abc&f=gold&m=ceiling&led=yes"))).toEqual(DEFAULT_SPEC);
    expect(fromQuery(new URLSearchParams(""))).toEqual(DEFAULT_SPEC);
  });
});

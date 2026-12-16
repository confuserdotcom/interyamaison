import { describe, expect, it } from "vitest";
import { type V3, inCone, onSphere, samplesFor, schedule } from "./photoLights";

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe("the photo's lights", () => {
  it("shares the passes out and weighs each kind back to one whole light", () => {
    for (const n of [16, 64, 128]) {
      const s = schedule(n, [0, 1, 1], [0, 1, -1]);
      expect(s).toHaveLength(n);
      for (const k of ["sun", "fill", "dome"] as const) {
        const of = s.filter((x) => x.kind === k);
        expect(of.reduce((t, x) => t + x.weight, 0) / n).toBeCloseTo(1, 6);
      }
    }
  });
  it("has no sun passes once the sun is down", () => {
    expect(schedule(64, null, [0, 1, -1]).some((s) => s.kind === "sun")).toBe(false);
  });
  it("lights every way a surface can face about the same (a quarter of the light, the sphere's mean cosine)", () => {
    const d = schedule(128, [0, 1, 1], [0, 1, -1]).filter((s) => s.kind === "dome").map((s) => s.dir);
    for (const n of [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0, -1, 0]] as V3[]) {
      const mean = d.reduce((t, x) => t + Math.max(0, dot(n, x)), 0) / d.length;
      expect(mean).toBeGreaterThan(0.23);
      expect(mean).toBeLessThan(0.27);
    }
  });
  it("keeps a cone round its direction, and every direction a unit long", () => {
    for (let i = 0; i < 20; i++) {
      const d = inCone([0, 2, 2], 0.07, (i + 0.5) / 20, (i * 0.37) % 1);
      expect(Math.hypot(...d)).toBeCloseTo(1, 6);
      expect(dot(d, [0, Math.SQRT1_2, Math.SQRT1_2])).toBeGreaterThan(Math.cos(Math.atan(0.0701)));
      expect(Math.hypot(...onSphere((i + 0.5) / 20, i / 20))).toBeCloseTo(1, 6);
    }
  });
  it("draws more lights on a faster device, within bounds", () => {
    expect(samplesFor(8)).toBe(192);
    expect(samplesFor(60)).toBe(104);
    expect(samplesFor(250)).toBe(48);
    expect(samplesFor(0)).toBe(192);
  });
});

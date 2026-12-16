import { describe, expect, it } from "vitest";
import { TUBE_RADIUS, tubeGeometry, tubeRadius } from "./neonTube";
import type { P2 } from "./neonPath";

const tris = (g: ReturnType<typeof tubeGeometry>) => (g.index ? g.index.count : g.attributes.position.count) / 3;

describe("tubeGeometry", () => {
  // a 100×50 px mask shown as a sign 1 m × 0.5 m: 1 px = 1 cm
  const map = { pw: 100, ph: 50, w: 1, h: 0.5 };

  it("puts a straight stroke where it is in the picture, in metres, y up, centred", () => {
    const g = tubeGeometry([[[10, 25], [90, 25]]], map, 0.004);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.min.x).toBeCloseTo(-0.4 - 0.004, 2);
    expect(b.max.x).toBeCloseTo(0.4 + 0.004, 2);
    expect(b.min.y).toBeCloseTo(-0.004, 3);
    expect(b.max.y).toBeCloseTo(0.004, 3);
    // the tube's back touches z = 0: it lies on the plate
    expect(b.min.z).toBeCloseTo(0, 3);
  });

  it("flips the picture's y: the top of the picture is the top of the sign", () => {
    const g = tubeGeometry([[[50, 5], [50, 10]]], map, 0.004);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.15);
  });

  it("is one geometry with normals for every stroke, its cost in proportion to the length", () => {
    const short = tubeGeometry([[[10, 25], [30, 25]]], map, 0.004);
    const long = tubeGeometry([[[10, 25], [90, 25]], [[10, 40], [90, 40]]], map, 0.004);
    expect(long.attributes.normal).toBeDefined();
    expect(tris(long) / tris(short)).toBeGreaterThan(4);
    expect(tris(long) / tris(short)).toBeLessThan(12);
  });

  it("keeps a whole word well under the room triangle budget", () => {
    // 6 m of tube, the longest a 2.4 m sign carries
    const zig: P2[][] = Array.from({ length: 3 }, (_, i) => [[0, i * 10], [100, i * 10]]);
    expect(tris(tubeGeometry(zig, { pw: 100, ph: 50, w: 2, h: 1 }, 0.004))).toBeLessThan(40000);
  });

  it("is an empty geometry when there is nothing to light", () => {
    expect(tubeGeometry([], map, 0.004).attributes.position.count).toBe(0);
  });
});

describe("tubeRadius", () => {
  it("follows the stroke but stays a real neon tube, 6 to 10 mm across", () => {
    expect(tubeRadius(1, 1000, 1)).toBe(TUBE_RADIUS.min);
    expect(tubeRadius(100, 1000, 1)).toBe(TUBE_RADIUS.max);
    const mid = tubeRadius(8, 1000, 1);
    expect(mid).toBeGreaterThan(TUBE_RADIUS.min);
    expect(mid).toBeLessThan(TUBE_RADIUS.max);
  });
});

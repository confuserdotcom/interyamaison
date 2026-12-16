import { describe, expect, it } from "vitest";
import { HOOK_BELOW, RAIL_HEIGHT, SHADOW_DEPTH, chordAt, hanger, standoffShade } from "./hanger";
import { DEFAULT_SPEC, outline } from "./mirror";
import { shapeIds } from "./site";

/** whether a point is inside a closed polygon (even-odd) */
function inside(pts: [number, number][], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

describe("chordAt", () => {
  const square: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  it("is the stretch of a level line inside the outline, round the middle", () => {
    expect(chordAt(square, 0)).toEqual([-1, 1]);
  });
  it("is null above the outline", () => {
    expect(chordAt(square, 2)).toBe(null);
  });
});

describe("hanger", () => {
  it("is none for a floor mirror: it leans, it does not hang", () => {
    expect(hanger("floor", outline("rect", 60, 160))).toBe(null);
  });

  for (const shape of shapeIds) {
    for (const [w, h] of [[40, 40], [60, 90], [120, 60]]) {
      it(`${shape} ${w}×${h}: the rail sits wholly behind the glass, near the top`, () => {
        const pts = outline(shape, w, h);
        const r = hanger("wall", pts)!;
        expect(r).not.toBe(null);
        const top = Math.max(...pts.map((p) => p[1]));
        // every corner of the rail, with a margin, is inside the outline: hidden from the front
        for (const x of [-r.width / 2 - 0.005, r.width / 2 + 0.005]) {
          for (const y of [r.top + 0.005, r.top - RAIL_HEIGHT - 0.005]) expect(inside(pts, x, y)).toBe(true);
        }
        // and it is in the top part of the mirror, where it would really be screwed
        expect(top - r.top).toBeLessThan((h / 100) * 0.35);
        expect(r.width).toBeGreaterThanOrEqual(0.06);
        expect(r.hook).toBeCloseTo(r.top - HOOK_BELOW);
      });
    }
  }

  it("is a sensible width on the default mirror", () => {
    const d = DEFAULT_SPEC;
    const r = hanger("wall", outline(d.shape, d.width, d.height))!;
    expect(r.width).toBeGreaterThan(0.15);
    expect(r.width).toBeLessThanOrEqual(0.4);
  });
});

describe("standoffShade", () => {
  it("darkens the wall most at the mirror's edge and not at all at the band's end", () => {
    expect(standoffShade(1)).toBeCloseTo(1 - SHADOW_DEPTH);
    expect(standoffShade(0)).toBe(1);
  });
  it("stays a soft shadow: never darker than half, never brighter than the wall", () => {
    for (let k = 0; k <= 1; k += 0.1) {
      expect(standoffShade(k)).toBeGreaterThanOrEqual(0.5);
      expect(standoffShade(k)).toBeLessThanOrEqual(1);
    }
  });
});

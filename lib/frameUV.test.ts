import { describe, expect, it } from "vitest";
import { along, unwrap } from "./frameUV";
import { offset, outline, perimeter } from "./mirror";
import { shapeIds } from "./site";

describe("along", () => {
  it("measures the outline's length", () => {
    for (const shape of shapeIds) {
      const o = outline(shape, 80, 120);
      expect(along(o).length).toBeCloseTo(perimeter(o), 6);
    }
  });

  it("runs along a side and across it: the grain follows the frame", () => {
    const o = outline("rect", 100, 100);
    const { at } = along(o);
    // two points down the right side: u changes, v (distance from the edge) does not
    const [u1, v1] = at(0.52, 0.2), [u2, v2] = at(0.52, -0.2);
    expect(Math.abs(u1 - u2)).toBeCloseTo(0.4, 2);
    expect(v1).toBeCloseTo(v2, 6);
    // two points across the side: u stays, v grows
    const [u3, v3] = at(0.5, 0), [u4, v4] = at(0.54, 0);
    expect(u3).toBeCloseTo(u4, 6);
    expect(v4 - v3).toBeCloseTo(0.04, 6);
  });

  it("gives every point of the frame band a place along it", () => {
    const o = outline("arch", 80, 160);
    const { at, length } = along(o);
    for (const [x, y] of offset(o, 0.025)) {
      const [u, v] = at(x, y);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(length);
      expect(v).toBeCloseTo(0.025, 2);
    }
  });
});

/** the nearest distance to an outline, by checking every segment */
function brute(o: [number, number][], x: number, y: number) {
  let best = Infinity;
  for (let i = 0; i < o.length; i++) {
    const [ax, ay] = o[i], [bx, by] = o[(i + 1) % o.length];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return best;
}

it("finds the truly nearest point, whatever order it is asked in", () => {
  for (const shape of shapeIds) {
    const o = outline(shape, 120, 160, 240);
    const { at } = along(o);
    const pts: [number, number][] = [];
    // the frame band in order, as the extrusion asks, then jumps all over
    for (const d of [0.045, 0.02, -0.002]) for (const [x, y] of offset(o, d)) pts.push([x, y]);
    let seed = 3;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400; i++) pts.push([(r() - 0.5) * 1.4, (r() - 0.5) * 1.8]);
    for (const [x, y] of pts) expect(at(x, y)[1], `${shape} ${x} ${y}`).toBeCloseTo(brute(o, x, y), 9);
  }
});

describe("unwrap", () => {
  it("leaves an ordinary face alone", () => {
    expect(unwrap([1, 1.1, 1.05], 4)).toEqual([1, 1.1, 1.05]);
  });
  it("joins a face across the start of the outline", () => {
    expect(unwrap([3.95, 0.02, 3.99], 4)).toEqual([3.95, 4.02, 3.99]);
  });
});

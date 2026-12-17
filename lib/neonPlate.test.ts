import { describe, expect, it } from "vitest";
import type { P2 } from "./neonPath";
import { cutPlate, distance2 } from "./neonPlate";

const inside = ([x, y]: P2, poly: P2[]) => poly.reduce((c, a, i) => {
  const b = poly[(i + 1) % poly.length];
  return (a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !c : c;
}, false);
const far = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]);

describe("distance2", () => {
  it("is the squared distance to the nearest seed", () => {
    const s = new Uint8Array(100); s[33] = 1; s[88] = 1;
    const d = distance2(s, 10, 10);
    for (let i = 0; i < 100; i++) {
      const at = (j: number) => (i % 10 - (j % 10)) ** 2 + (Math.floor(i / 10) - Math.floor(j / 10)) ** 2;
      expect(d[i]).toBe(Math.min(at(33), at(88)));
    }
  });
});

describe("cutPlate", () => {
  const bar: P2[] = [[100, 100], [300, 100]];
  it("reaches the margin past a tube, all round", () => {
    const { outline } = cutPlate([bar], 20, 2)!;
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    expect(Math.abs(Math.min(...xs) - 80)).toBeLessThan(4);
    expect(Math.abs(Math.max(...xs) - 320)).toBeLessThan(4);
    expect(Math.abs(Math.min(...ys) - 80)).toBeLessThan(4);
    expect(Math.abs(Math.max(...ys) - 120)).toBeLessThan(4);
  });
  it("is one piece, even for words far apart, and holds every tube", () => {
    const words: P2[][] = [bar, [[480, 100], [600, 100]], [[300, 260], [420, 260]]];
    const { outline } = cutPlate(words, 20, 2)!;
    for (const p of words.flat()) expect(inside(p, outline)).toBe(true);
  });
  it("puts the four stand-offs on the plate, clear of the tubes", () => {
    const { outline, mounts } = cutPlate([bar], 20, 2)!;
    expect(mounts).toHaveLength(4);
    for (const m of mounts) {
      expect(inside(m, outline)).toBe(true);
      expect(Math.abs(m[1] - 100) >= 8 || m[0] < 92 || m[0] > 308).toBe(true);
    }
    expect(far(mounts[0], mounts[1])).toBeGreaterThan(120);
  });
  it("is nothing without a tube", () => expect(cutPlate([], 20, 2)).toBeNull());
});

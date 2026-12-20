import { describe, expect, it } from "vitest";
import { smooth, simplify, strokeWidth, thin, trace, tubePaths } from "./neonPath";

/** a w×h mask with the pixels `on(x, y)` set */
function mask(w: number, h: number, on: (x: number, y: number) => boolean) {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) m[y * w + x] = 1;
  return m;
}
const count = (m: Uint8Array) => m.reduce((s, v) => s + v, 0);
const len = (p: [number, number][]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

describe("thin", () => {
  it("leaves a thick bar as a line one pixel wide, about as long as the bar", () => {
    const W = 60, H = 20;
    const s = thin(mask(W, H, (x, y) => x >= 10 && x < 50 && y >= 7 && y < 13), W, H);
    const cols = new Set<number>(), perCol = new Map<number, number>();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (s[y * W + x]) { cols.add(x); perCol.set(x, (perCol.get(x) ?? 0) + 1); }
    expect(cols.size).toBeGreaterThan(30);
    expect(Math.max(...perCol.values())).toBe(1);
  });
  it("keeps a ring a ring: the thinned line still closes", () => {
    const W = 50, H = 50;
    const s = thin(mask(W, H, (x, y) => { const r = Math.hypot(x - 25, y - 25); return r >= 12 && r <= 17; }), W, H);
    const paths = trace(s, W, H);
    expect(paths.length).toBe(1);
    const p = paths[0];
    expect(Math.hypot(p[0][0] - p.at(-1)![0], p[0][1] - p.at(-1)![1])).toBeLessThan(2);
    expect(len(p)).toBeGreaterThan(2 * Math.PI * 13);
  });
  it("does not touch an empty mask", () => {
    expect(count(thin(new Uint8Array(100), 10, 10))).toBe(0);
  });
});

describe("trace", () => {
  it("turns a one-pixel line into one path, end to end", () => {
    const W = 30, H = 5;
    const paths = trace(mask(W, H, (x, y) => y === 2 && x >= 3 && x <= 25), W, H);
    expect(paths.length).toBe(1);
    const xs = paths[0].map((q) => q[0]).sort((a, b) => a - b);
    expect(xs[0]).toBe(3);
    expect(xs.at(-1)).toBe(25);
  });
  it("splits a cross at its middle into four arms (or two lines), covering every pixel", () => {
    const W = 31, H = 31;
    const m = mask(W, H, (x, y) => (x === 15 && y >= 3 && y <= 27) || (y === 15 && x >= 3 && x <= 27));
    const paths = trace(m, W, H);
    expect(paths.length).toBeGreaterThanOrEqual(2);
    const seen = new Set(paths.flat().map(([x, y]) => y * W + x));
    for (let i = 0; i < m.length; i++) if (m[i]) expect(seen.has(i)).toBe(true);
  });
  it("follows a staircase diagonal as one path, not a pile of stubs", () => {
    const W = 30, H = 30;
    const paths = trace(mask(W, H, (x, y) => x >= 2 && x <= 26 && (y === x || y === x + 1)), W, H);
    expect(paths.length).toBe(1);
  });
});

describe("simplify", () => {
  it("keeps the ends and the corner of an L, drops the straight runs", () => {
    const L: [number, number][] = [];
    for (let i = 0; i <= 10; i++) L.push([i, 0]);
    for (let i = 1; i <= 10; i++) L.push([10, i]);
    expect(simplify(L, 0.5)).toEqual([[0, 0], [10, 0], [10, 10]]);
  });
});

describe("tubePaths", () => {
  it("drops the stubs that thinning leaves at the corners of thick strokes", () => {
    const W = 80, H = 40;
    // a thick L: thinning leaves a short spur at the outer corner
    const m = mask(W, H, (x, y) => (x >= 10 && x < 70 && y >= 26 && y < 34) || (x >= 10 && x < 18 && y >= 4 && y < 34));
    const paths = tubePaths(m, W, H, 8);
    expect(paths.length).toBeLessThanOrEqual(2);
    const total = paths.reduce((s, p) => s + len(p), 0);
    // the centre line of the L: about 26 down and 56 across
    expect(total).toBeGreaterThan(70);
    expect(total).toBeLessThan(95);
  });
  it("keeps the dots: an i has a stem and a dot, two Arabic points stay two", () => {
    const W = 60, H = 60;
    const disc = (cx: number, cy: number) => (x: number, y: number) => Math.hypot(x - cx, y - cy) <= 4;
    const i = tubePaths(mask(W, H, (x, y) => (x >= 26 && x < 34 && y >= 24 && y < 54) || disc(30, 10)(x, y)), W, H, 8);
    expect(i.length).toBe(2);
    const dot = i.find((p) => p[0][1] < 18)!;
    expect(dot.every(([x, y]) => Math.hypot(x - 30, y - 10) < 2)).toBe(true);
    expect(tubePaths(mask(W, H, (x, y) => disc(15, 30)(x, y) || disc(45, 30)(x, y)), W, H, 8).length).toBe(2);
  });
  it("keeps a real stroke at a join, however short, and cuts only the corner's stub (CON-275)", () => {
    const W = 90, H = 70;
    // the start of an m: a stem, an arch leaving it 8 px under its top. That top is the first tooth.
    const stem = (x: number, y: number) => x >= 14 && x < 22 && y >= 10 && y < 60;
    const arch = (x: number, y: number) => { const d = Math.hypot(x - 36, y - 42); return y <= 42 && d >= 14 && d <= 22; };
    const paths = tubePaths(mask(W, H, (x, y) => stem(x, y) || arch(x, y) || (x >= 50 && x < 58 && y >= 42 && y < 60)), W, H, 8);
    expect(Math.min(...paths.flat().filter(([x]) => x < 24).map(([, y]) => y))).toBeLessThan(16);
  });
  it("follows a stroke to its tip: the round end of the tube reaches the end of the ink (CON-275)", () => {
    const W = 80, H = 30;
    const [p] = tubePaths(mask(W, H, (x, y) => x >= 10 && x < 70 && y >= 11 && y < 19), W, H, 8);
    const xs = p.map(([x]) => x);
    expect(Math.min(...xs)).toBeLessThanOrEqual(10 + 5.5);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(69 - 5.5);
  });
  it("closes a loop narrower than the tube, and keeps one a tube can go round (CON-275)", () => {
    const W = 60, H = 60;
    const stroke = (x: number, y: number) => x >= 8 && x < 52 && y >= 24 && y < 36;
    const pinhole = tubePaths(mask(W, H, (x, y) => stroke(x, y) && Math.hypot(x - 30, y - 30) > 2), W, H, 12);
    expect(pinhole.length).toBe(1);
    expect(pinhole[0].every(([, y]) => Math.abs(y - 29.5) < 2)).toBe(true);
    // the same hole size against a thin stroke is a real loop, like the eye of an e
    const eye = tubePaths(mask(W, H, (x, y) => { const d = Math.hypot(x - 30, y - 30); return d >= 8 && d <= 12; }), W, H, 4);
    expect(eye.flat().every(([x, y]) => Math.hypot(x - 30, y - 30) > 7)).toBe(true);
  });
  it("leaves a speck in a photographed drawing dark", () => {
    const W = 60, H = 60;
    expect(tubePaths(mask(W, H, (x, y) => (x >= 10 && x < 50 && y >= 36 && y < 44) || (x === 5 && y === 5)), W, H, 8).length).toBe(1);
  });
  it("is empty for an empty mask", () => {
    expect(tubePaths(new Uint8Array(400), 20, 20, 4)).toEqual([]);
  });
});

describe("strokeWidth", () => {
  it("measures how wide a drawing's lines are, when nobody says", () => {
    const W = 60, H = 20;
    const m = mask(W, H, (x, y) => x >= 10 && x < 50 && y >= 7 && y < 13);
    const sw = strokeWidth(m, thin(m, W, H));
    expect(sw).toBeGreaterThan(5);
    expect(sw).toBeLessThan(8);
  });
});

describe("smooth", () => {
  it("turns a staircase into a slope and leaves the ends where they are", () => {
    const stairs: [number, number][] = Array.from({ length: 41 }, (_, i) => [i, Math.floor(i / 2)]);
    const p = smooth(stairs, 4);
    expect([p[0], p.at(-1)]).toEqual([stairs[0], stairs.at(-1)]);
    const bend = (q: [number, number][]) => Math.max(...q.slice(1, -1).map(([, y], i) => Math.abs(q[i][1] - 2 * y + q[i + 2][1])));
    expect(bend(p.slice(6, -6))).toBeLessThan(bend(stairs) / 3);
  });
  it("keeps a loop closed", () => {
    const ring: [number, number][] = Array.from({ length: 41 }, (_, i) => [20 + 10 * Math.cos((i * Math.PI) / 20), 20 + 10 * Math.sin((i * Math.PI) / 20)]);
    const p = smooth(ring, 3);
    expect(p.at(-1)).toEqual(p[0]);
  });
});

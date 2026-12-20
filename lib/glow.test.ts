import { describe, expect, it } from "vitest";
import { BLOOM_FROM, FRONT_BAND, FRONT_GLOW, FRONT_STRIP, GLOW_INSIDE, GLOW_REACH, fair, folded, glowAt, glowBand, ledLevels, lightColors, ringBand, triArea } from "./glow";
import { DEFAULT_SPEC, FRAME_WIDTH, area, normalize, offset, outline } from "./mirror";
import type { Pt } from "./sketch";
import { type ShapeId, shapeIds } from "./site";

describe("glowAt", () => {
  it("is full behind the mirror and at its edge, gone at the reach", () => {
    expect(glowAt(-0.02)).toBe(1);
    expect(glowAt(0)).toBe(1);
    expect(glowAt(GLOW_REACH)).toBe(0);
    expect(glowAt(GLOW_REACH + 0.1)).toBe(0);
  });
  it("only ever fades going outwards", () => {
    let last = 1;
    for (let d = 0; d <= GLOW_REACH; d += 0.005) {
      const g = glowAt(d);
      expect(g).toBeLessThanOrEqual(last);
      last = g;
    }
  });
  it("falls off fast near the edge: half gone within the first fifth of the reach", () => {
    expect(glowAt(GLOW_REACH / 5)).toBeLessThan(0.5);
    expect(glowAt(GLOW_REACH / 2)).toBeGreaterThan(0);
  });
});

describe("lightColors (CON-288)", () => {
  it("keeps the strength in alpha on plain white, so nothing covers the wall where no light lands", () => {
    expect([...lightColors(new Float32Array([1, 0.5, 0]))]).toEqual([1, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 1, 0]);
  });
  it("a halo's outer ring is fully see-through", () => {
    const n = 48, g = glowBand(outline("round", 0.8, 0.8, n));
    const c = lightColors(g.strength);
    expect(c).toHaveLength((g.positions.length / 3) * 4);
    for (let i = g.strength.length - n; i < g.strength.length; i++) expect(c[i * 4 + 3]).toBe(0);
  });
});

describe("glowBand", () => {
  const o = outline("arch", 80, 160);
  const g = glowBand(o, 10);
  it("starts hidden behind the mirror and ends at the reach", () => {
    expect(g.ds[0]).toBeCloseTo(-GLOW_INSIDE);
    expect(g.ds[g.ds.length - 1]).toBeCloseTo(GLOW_REACH);
  });
  it("has a vertex per outline point per ring and closes every ring", () => {
    expect(g.positions.length).toBe(10 * o.length * 3);
    expect(g.strength.length).toBe(10 * o.length);
    expect(g.index.length).toBe(9 * o.length * 6);
    expect(Math.max(...g.index)).toBe(10 * o.length - 1);
  });
  it("follows the shape: the outer ring is the outline grown by the reach", () => {
    const n = o.length;
    const outer = Array.from({ length: n }, (_, i) => [g.positions[(9 * n + i) * 3], g.positions[(9 * n + i) * 3 + 1]] as [number, number]);
    expect(area(outer)).toBeCloseTo(area(offset(o, GLOW_REACH)), 6);
  });
  it("is strongest inside and nothing on the outer ring", () => {
    const n = o.length;
    expect(g.strength[0]).toBe(1);
    expect(g.strength[9 * n]).toBe(0);
  });
});

describe("LED brightness", () => {
  const TONES = ["#ffd49a", "#fff0dc", "#dfeeff"];
  const peak = (hex: string, k: number) => Math.max(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)) * k;
  it("never blooms the wall wash, day or evening, in any tone", () => {
    for (const ev of [false, true]) for (const t of TONES) expect(peak(t, ledLevels(ev).halo)).toBeLessThan(BLOOM_FROM);
  });
  it("is a faint tint by day, a third or less of the evening wash", () => {
    expect(ledLevels(false).halo).toBeLessThanOrEqual(ledLevels(true).halo / 3);
  });
  it("only blooms the front strip in the evening", () => {
    for (const t of TONES) {
      expect(peak(t, ledLevels(false).strip)).toBeLessThan(BLOOM_FROM);
      expect(peak(t, ledLevels(true).strip)).toBeGreaterThan(BLOOM_FROM);
    }
  });
  it("lights the room in front only in the evening, more as the night deepens (CON-129)", () => {
    expect(ledLevels(false).room).toBe(0);
    expect(ledLevels(true, 0).room).toBeGreaterThan(0);
    expect(ledLevels(true, 1).room).toBeGreaterThan(ledLevels(true, 0).room);
  });
  it("keeps the front strip's colour at night: its frosted edges stay below the clip, only its core blooms (CON-129)", () => {
    const edge = Math.min(...FRONT_STRIP.map(([, k]) => k));
    for (const t of TONES) {
      expect(peak(t, ledLevels(true, 1).strip)).toBeGreaterThan(BLOOM_FROM);
      expect(peak(t, ledLevels(true, 1).strip * edge)).toBeLessThan(BLOOM_FROM);
    }
  });
});

describe("front light band", () => {
  const inside = (p: number[], a: number[], b: number[], c: number[]) => {
    const s = (u: number[], v: number[], w: number[]) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
    const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  for (const shape of ["arch", "round", "rect", "oval", "capsule", "organic", "wavy"] as const) {
    it(`${shape}: lights only a band set in from the edge, never the middle of the glass`, () => {
      const o = outline(shape, 80, 160);
      const b = ringBand(o, [[FRONT_BAND[0], 1], [FRONT_BAND[1], 1]]);
      const P = (i: number) => [b.positions[i * 3], b.positions[i * 3 + 1]];
      for (const probe of [[0, 0], [0, 0.4], [0, -0.5], [0.2, 0]]) {
        for (let t = 0; t < b.index.length; t += 3) expect(inside(probe, P(b.index[t]), P(b.index[t + 1]), P(b.index[t + 2]))).toBe(false);
      }
      expect(FRONT_BAND[0] - FRONT_BAND[1]).toBeCloseTo(0.025);
      expect(FRONT_GLOW[0][1]).toBe(0);
      expect(FRONT_GLOW.at(-1)![1]).toBe(0);
    });
  }
  it("is frosted: brightest along its middle, softer at both edges, exactly as wide as the band (CON-129)", () => {
    expect(FRONT_STRIP[0][0]).toBe(FRONT_BAND[0]);
    expect(FRONT_STRIP.at(-1)![0]).toBe(FRONT_BAND[1]);
    const ks = FRONT_STRIP.map(([, k]) => k);
    expect(Math.max(...ks)).toBe(1);
    expect(ks[0]).toBeLessThan(1);
    expect(ks.at(-1)!).toBeLessThan(1);
    expect(ks.indexOf(1)).toBeGreaterThan(0);
    expect(ks.indexOf(1)).toBeLessThan(ks.length - 1);
  });
});

describe("front light band at the corners", () => {
  // the folded area of a band: triangles wound the other way from the rest
  // the area wound the wrong way: a fold over itself, or the whole band facing the wall
  const backwards = (b: ReturnType<typeof ringBand>) => {
    let neg = 0;
    for (let t = 0; t < b.index.length; t += 3) neg += Math.max(0, -triArea(b.positions, b.index[t], b.index[t + 1], b.index[t + 2]));
    return neg;
  };
  const sizes = (shape: ShapeId) => {
    const all = [[30, 30], [40, 60], [50, 70], [80, 160], [120, 60], [60, 200], [140, 200], [100, 100]];
    return all.map(([w, h]) => normalize({ ...DEFAULT_SPEC, shape, width: w, height: h })).map((s) => [s.width, s.height]);
  };
  // the outline the studio builds the front strip and its glow on (MirrorModel)
  const frontOf = (o: Pt[]) => fair(o, [...FRONT_GLOW, ...FRONT_STRIP].map(([d]) => d));
  it("faces the room and never folds over itself (folds lit up as bright triangles in the corners)", () => {
    for (const shape of shapeIds) for (const [w, h] of sizes(shape)) {
      const o = frontOf(outline(shape, w, h, 240));
      for (const rings of [FRONT_GLOW, FRONT_STRIP, [[FRONT_BAND[0], 1], [FRONT_BAND[1], 1]] as [number, number][]]) {
        // under a square millimetre in all, too small to see
        expect(backwards(ringBand(o, rings)), `${shape} ${w}x${h}`).toBeLessThan(1e-6);
      }
    }
  });
  it("keeps the exact outline of every shape that does not need smoothing; only the wavy one sweeps through its waves (CON-158)", () => {
    for (const shape of shapeIds) for (const [w, h] of sizes(shape)) {
      const o = outline(shape, w, h, 240);
      if (shape !== "wavy") expect(frontOf(o), `${shape} ${w}x${h}`).toBe(o);
    }
    // a small wavy mirror needs it; the strip still follows the waves, only softer: never further
    // from the edge than the strip is deep
    let smoothed = 0;
    for (const [w, h] of sizes("wavy")) {
      const o = outline("wavy", w, h, 240), f = frontOf(o);
      if (f === o) continue;
      smoothed++;
      expect(Math.max(...f.map((p, i) => Math.hypot(p[0] - o[i][0], p[1] - o[i][1]))), `${w}x${h}`).toBeLessThan(-FRONT_BAND[1]);
    }
    expect(smoothed).toBeGreaterThan(0);
    // softened, never shrunk: the wall glow of a sun mirror stays as wide as the mirror
    const sun = outline("sun", 80, 80, 240);
    const wash = fair(sun, [-GLOW_INSIDE, GLOW_REACH]);
    expect(wash).not.toBe(sun);
    expect(area(wash)).toBeCloseTo(area(sun), 4);
  });
  it("faces the room on the wall wash too, and never folds there either", () => {
    for (const shape of shapeIds) for (const [w, h] of sizes(shape)) {
      const g = glowBand(outline(shape, w, h, 240));
      let sum = 0;
      for (let t = 0; t < g.index.length; t += 3) sum += triArea(g.positions, g.index[t], g.index[t + 1], g.index[t + 2]);
      expect(sum, shape).toBeGreaterThan(0);
      expect(folded(g), `${shape} ${w}x${h}`).toBeLessThan(1e-6);
    }
  });
  it("draws a wavy mirror's frame without folds, at every width (CON-158)", () => {
    for (const fw of Object.values(FRAME_WIDTH)) for (const [w, h] of sizes("wavy")) {
      const edge = outline("wavy", w, h, 240);
      const moulding = fair(edge, [0, fw + 0.02]);
      expect(folded(ringBand(moulding, [[0, 1], [fw, 1]])), `${fw} ${w}x${h}`).toBeLessThan(1e-6);
    }
  });
  it("turns the arch's square bottom corners square, the same distance from both edges", () => {
    const o = outline("arch", 80, 160, 240);
    for (const d of [FRONT_BAND[0], FRONT_BAND[1]]) {
      const ring = offset(o, d);
      const right = Math.max(...ring.map((p) => p[0])), bottom = Math.min(...ring.map((p) => p[1]));
      expect(right).toBeCloseTo(0.4 + d, 4);
      expect(bottom).toBeCloseTo(-0.8 - d, 4);
      // the corner point itself is there, not cut across
      expect(ring.some(([x, y]) => Math.abs(x - right) < 1e-4 && Math.abs(y - bottom) < 1e-4)).toBe(true);
    }
  });
});

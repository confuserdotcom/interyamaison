import { describe, expect, it } from "vitest";
import { checker, concrete, fbm, hex, normalMap, periodicNoise, plaster, rng, tiles, weave, woodFloor, woodGrain } from "./procTex";

describe("noise", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    const a = rng(7), b = rng(7), c = rng(8);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
  });
  it("repeats exactly every period, so textures have no seam", () => {
    const n = periodicNoise(8, 3);
    for (const [x, y] of [[0.3, 0.7], [2.5, 5.25], [7.9, 0.1]]) {
      expect(n(x + 8, y)).toBeCloseTo(n(x, y), 10);
      expect(n(x, y + 8)).toBeCloseTo(n(x, y), 10);
    }
    const f = fbm(4, 4, 1);
    expect(f(1, 0.4)).toBeCloseTo(f(0, 0.4), 10);
    expect(f(0.2, 1)).toBeCloseTo(f(0.2, 0), 10);
  });
  it("stays within 0..1", () => {
    const f = fbm(4, 5, 2);
    for (let i = 0; i < 500; i++) {
      const v = f(Math.random(), Math.random());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

const all = {
  plaster: () => plaster(hex("#efe8dc"), 64),
  woodFloor: () => woodFloor(hex("#d9c19e"), hex("#a8875f"), 64),
  woodGrain: () => woodGrain(hex("#c9a77c"), hex("#8c6a45"), 64),
  tiles: () => tiles(hex("#f4f2ee"), hex("#c9c5bd"), 4, 0.03, 64),
  zellige: () => tiles(hex("#2f6f73"), hex("#d8d2c6"), 6, 0.12, 64),
  checker: () => checker(hex("#3a3532"), hex("#efe9df"), 4, 64),
  concrete: () => concrete(hex("#cfcbc4"), 64),
  weave: () => weave(hex("#f4f1ec"), 8, 64),
};

describe("surfaces", () => {
  for (const [name, make] of Object.entries(all)) {
    it(`${name}: full maps, opaque, and the same every time`, () => {
      const s = make();
      expect(s.color.length).toBe(64 * 64 * 4);
      expect(s.rough.length).toBe(64 * 64 * 4);
      expect(s.height.length).toBe(64 * 64);
      for (let k = 3; k < s.color.length; k += 4) expect(s.color[k]).toBe(255);
      expect(make().color).toEqual(s.color);
    });
    it(`${name}: has some texture but keeps its colour`, () => {
      const s = make();
      const lum: number[] = [];
      for (let k = 0; k < s.color.length; k += 4) lum.push(0.2126 * s.color[k] + 0.7152 * s.color[k + 1] + 0.0722 * s.color[k + 2]);
      const mean = lum.reduce((a, b) => a + b) / lum.length;
      const sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length);
      expect(sd).toBeGreaterThan(0.5);
      // plaster is a wall: it must read as one colour, not as a pattern
      if (name === "plaster") expect(sd).toBeLessThan(6);
    });
  }

  it("plaster stays close to the chosen wall colour", () => {
    const base = hex("#efe8dc"), s = plaster(base, 64);
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < s.color.length; k += 4) { r += s.color[k]; g += s.color[k + 1]; b += s.color[k + 2]; }
    const n = s.color.length / 4;
    expect(Math.abs(r / n - base[0])).toBeLessThan(6);
    expect(Math.abs(g / n - base[1])).toBeLessThan(6);
    expect(Math.abs(b / n - base[2])).toBeLessThan(6);
  });

  it("glazed tiles are shinier than their grout", () => {
    const s = tiles(hex("#f4f2ee"), hex("#c9c5bd"), 4, 0.03, 64);
    const at = (x: number, y: number) => s.rough[(y * 64 + x) * 4 + 1];
    expect(at(8, 8)).toBeLessThan(at(0, 8));
  });
});

describe("normalMap", () => {
  it("points straight out on a flat surface", () => {
    const n = normalMap(new Float32Array(16).fill(0.5), 4);
    for (let k = 0; k < n.length; k += 4) expect([n[k], n[k + 1], n[k + 2]]).toEqual([128, 128, 255]);
  });
  it("tilts away from a rise, in the OpenGL convention", () => {
    // height grows with x and with y (y is up in a DataTexture)
    const size = 8, h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = (x + y) / 100;
    const n = normalMap(h, size);
    const k = (3 * size + 3) * 4;
    expect(n[k]).toBeLessThan(128);
    expect(n[k + 1]).toBeLessThan(128);
  });
});

describe("the surfaces painted by the worker", () => {
  it("come out at the size announced for them, near the flat colour shown first", async () => {
    const { FLAT, SIZE, paint } = await import("./surfaceMaps");
    for (const id of Object.keys(SIZE) as (keyof typeof SIZE)[]) {
      const p = paint(id);
      expect(p.size, id).toBe(SIZE[id]);
      expect(p.color.length, id).toBe(SIZE[id] ** 2 * 4);
      const flat = hex(FLAT[id]);
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let i = c; i < p.color.length; i += 4) sum += p.color[i];
        expect(Math.abs(sum / SIZE[id] ** 2 - flat[c]), `${id} channel ${c}, average ${Math.round(sum / SIZE[id] ** 2)}`).toBeLessThan(14);
      }
    }
  });
});

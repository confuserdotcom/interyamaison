import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { LEAF_SHAPE, buildPlant, leafBlade, potProfile, soilHeight } from "./plant";

const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const C = new THREE.Color("#2f4a26"), E = new THREE.Color("#7f9e5a");

describe("leaf outline", () => {
  it("is closed at the base and the tip, widest in between", () => {
    for (const f of Object.values(LEAF_SHAPE)) {
      expect(f(0)).toBeCloseTo(0, 5);
      expect(f(1)).toBeCloseTo(0, 5);
      expect(Math.max(...Array.from({ length: 21 }, (_, i) => f(i / 20)))).toBeGreaterThan(0.85);
    }
  });
  it("is broad near the base for the floor plant, sword-like for the snake plant", () => {
    expect(LEAF_SHAPE.floor(0.3)).toBeGreaterThan(0.8);
    expect(LEAF_SHAPE.snake(0.2)).toBeGreaterThan(0.85);
    expect(LEAF_SHAPE.snake(0.7)).toBeGreaterThan(0.55);
  });
});

describe("a leaf blade", () => {
  const flat = leafBlade({ kind: "floor", length: 0.3, width: 0.2, droop: 0, fold: 0, twist: 0 }, C, E, 1);
  const bent = leafBlade({ kind: "floor", length: 0.3, width: 0.2, droop: 1.2, fold: 0.3, twist: 0 }, C, E, 1);
  const ys = (b: typeof flat) => b.pos.filter((_, i) => i % 3 === 1);
  const xs = (b: typeof flat) => b.pos.filter((_, i) => i % 3 === 0);
  const zs = (b: typeof flat) => b.pos.filter((_, i) => i % 3 === 2);
  it("is as long and as wide as asked when flat", () => {
    expect(Math.max(...ys(flat))).toBeCloseTo(0.3, 2);
    expect(Math.max(...xs(flat)) - Math.min(...xs(flat))).toBeGreaterThan(0.18);
    expect(Math.max(...xs(flat)) - Math.min(...xs(flat))).toBeLessThanOrEqual(0.2001);
  });
  it("is mirror-symmetric about its midrib", () => {
    const x = xs(flat);
    expect(x.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 6);
  });
  it("droops: the tip falls below the base and the blade gets shorter in height", () => {
    expect(Math.min(...zs(bent))).toBeLessThan(-0.05);
    expect(Math.max(...ys(bent))).toBeLessThan(0.3);
  });
  it("has one colour per vertex and only valid triangles", () => {
    expect(flat.col.length).toBe(flat.pos.length);
    const n = flat.pos.length / 3;
    expect(flat.idx.every((i) => i >= 0 && i < n)).toBe(true);
    expect(flat.idx.length % 3).toBe(0);
  });
});

describe("a whole plant", () => {
  const soil = soilHeight(0.42);
  for (const kind of ["floor", "snake"] as const) {
    it(`${kind}: grows out of the soil, stays round the pot, is the same for a seed`, () => {
      const a = buildPlant(kind, 42, soil), b = buildPlant(kind, 42, soil), c = buildPlant(kind, 7, soil);
      const bb = box(a.leaves);
      expect(bb.min.y).toBeGreaterThan(soil - 0.08);
      expect(bb.max.y).toBeGreaterThan(soil + 0.35);
      expect(bb.max.y).toBeLessThan(1.8);
      expect(Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z)).toBeLessThan(0.75);
      expect(a.leaves.attributes.position.count).toBe(b.leaves.attributes.position.count);
      expect(Array.from(a.leaves.attributes.position.array.slice(0, 30))).toEqual(Array.from(b.leaves.attributes.position.array.slice(0, 30)));
      expect(Array.from(a.leaves.attributes.position.array.slice(0, 30))).not.toEqual(Array.from(c.leaves.attributes.position.array.slice(0, 30)));
      expect(a.leaves.attributes.normal).toBeDefined();
      expect(a.leaves.attributes.color).toBeDefined();
    });
  }
  it("floor plant: leaves held out, faces turned upwards on average", () => {
    const g = buildPlant("floor", 3, soil).leaves, n = g.attributes.normal;
    let up = 0;
    for (let i = 0; i < n.count; i++) up += Math.abs(n.getY(i));
    expect(up / n.count).toBeGreaterThan(0.45);
  });
  it("snake plant: tall and narrow, no stems", () => {
    const p = buildPlant("snake", 3, soil), bb = box(p.leaves);
    expect(p.stems).toBeNull();
    expect(bb.max.y - soil).toBeGreaterThan(0.4);
    expect(Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z)).toBeLessThan(bb.max.y - soil);
  });
  it("floor plant: every stem starts in the soil", () => {
    const p = buildPlant("floor", 3, soil);
    expect(box(p.stems!).min.y).toBeGreaterThan(soil - 0.03);
  });
});

describe("the pot", () => {
  it("starts on the floor, has its rim at the top and its soil inside", () => {
    const p = potProfile(0.19, 0.42);
    expect(p[0].y).toBe(0);
    expect(Math.max(...p.map((v) => v.y))).toBeCloseTo(0.42);
    expect(Math.max(...p.map((v) => v.x))).toBeGreaterThanOrEqual(0.19);
    expect(soilHeight(0.42)).toBeLessThan(0.42);
    expect(soilHeight(0.42)).toBeGreaterThan(0.3);
  });
});

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { mannequinGeometry } from "./mannequin";

describe("mannequinGeometry", () => {
  const g = mannequinGeometry();
  g.computeBoundingBox();
  const box = g.boundingBox as THREE.Box3;

  it("is one geometry with no material groups, so it draws in one call", () => {
    expect(g.groups.length).toBe(0);
  });

  it("stands on the floor and is as tall as its height", () => {
    expect(box.min.y).toBeGreaterThanOrEqual(-0.001);
    expect(box.min.y).toBeLessThan(0.01);
    expect(box.max.y).toBeCloseTo(1, 2);
  });

  it("has an adult's breadth: about a quarter of its height across the shoulders", () => {
    const wide = box.max.x - box.min.x;
    expect(wide).toBeGreaterThan(0.3);
    expect(wide).toBeLessThan(0.4);
    // and is centred on its feet
    expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(0.001);
  });

  it("points its feet at the wall (-z)", () => {
    expect(box.min.z).toBeLessThan(-0.11);
    expect(box.max.z).toBeLessThan(0.08);
  });

  it("stays light: well under 10 000 triangles", () => {
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    expect(tris).toBeLessThan(10_000);
  });
});

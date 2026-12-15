import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { isTemplate, stationCopies } from "./stations";

const piece = (name: string, x = 0, z = 0) => {
  const o = new THREE.Group();
  o.name = name;
  o.position.set(x, 0, z);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  shadow.name = `${name}-shadow`;
  o.add(shadow);
  return o;
};

describe("salon stations (CON-128)", () => {
  it("knows a station template by its name, and nothing else", () => {
    expect(isTemplate(piece("station-chair"))).toBe(true);
    expect(isTemplate(piece("sofa"))).toBe(false);
    expect(isTemplate(piece("lived-towel"))).toBe(false);
  });

  it("puts one copy under each mirror, at the template's depth", () => {
    const chair = piece("station-chair", 0, 1.25);
    const copies = stationCopies([piece("sofa"), chair], [-1.1, 0, 1.1]);
    expect(copies.map((c) => c.position.x)).toEqual([-1.1, 0, 1.1]);
    for (const c of copies) expect(c.position.z).toBe(1.25);
  });

  it("copies the contact shadow with the chair and shares geometry and materials (no new GPU upload)", () => {
    const chair = piece("station-chair", 0, 1.25);
    const [c] = stationCopies([chair], [0.5]);
    expect(c).not.toBe(chair);
    const shadow = c.children[0] as THREE.Mesh, orig = chair.children[0] as THREE.Mesh;
    expect(shadow.name).toBe("station-chair-shadow");
    expect(shadow.geometry).toBe(orig.geometry);
    expect(shadow.material).toBe(orig.material);
  });

  it("gives nothing when the set has no template (an older set file): the code chair stays", () => {
    expect(stationCopies([piece("sofa")], [0])).toEqual([]);
    expect(stationCopies([], [0])).toEqual([]);
  });

  it("keeps the same copies for the same mirrors, so React does not remount them every render", () => {
    const set = [piece("station-chair", 0, 1.25)];
    const [a0, a1] = stationCopies(set, [0, 1]);
    const [b0, b1] = stationCopies(set, [0, 1]);
    expect(b0).toBe(a0);
    expect(b1).toBe(a1);
  });
});

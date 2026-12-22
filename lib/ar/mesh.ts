// What both AR files need from a part: plain triangles, its colours in linear light, and the
// mirror set up as a phone places it (ADR 0035).
import * as THREE from "three";
import { LEAN, type MirrorSpec } from "@/lib/mirror";
import { type Part, mirrorParts } from "@/lib/mirrorParts";

/** a geometry as indexed triangles with normals; uvs when it has them */
export function triangles(g: THREE.BufferGeometry) {
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), uv = g.getAttribute("uv");
  const flat = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
    const out = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
    return out;
  };
  const index = g.getIndex();
  const indices = index ? Uint32Array.from(index.array as ArrayLike<number>) : Uint32Array.from({ length: pos.count }, (_, i) => i);
  return { positions: flat(pos, 3), normals: flat(nor, 3), uvs: uv ? flat(uv, 2) : null, indices };
}

/** an sRGB colour (#rrggbb) in linear light, as both file formats want */
export function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)];
}

export type Placement = "wall" | "floor";

/**
 * One mirror, as the phone places it, at its real size in metres. A wall mirror: its back on
 * the wall the phone finds (z = 0), its centre at the origin. A floor mirror: its foot on the
 * floor (y = 0), leaning back against the wall at the studio's angle. A set of several
 * shows one of its mirrors: the client sees the piece itself on the wall.
 */
export function arModel(spec: MirrorSpec): { parts: Part[]; placement: Placement } {
  const parts = mirrorParts({ ...spec, qty: 1 });
  const placement: Placement = spec.mount === "floor" ? "floor" : "wall";
  // lean back about the foot, the top towards the wall (-z), as the studio stands it (placement())
  if (placement === "floor") for (const p of parts) p.geometry.rotateX(-LEAN);
  // then the box's back is the wall (the frame's bevel reaches a little behind z = 0), and a floor
  // mirror's lowest point is the floor
  const b = new THREE.Box3();
  for (const p of parts) { p.geometry.computeBoundingBox(); b.union(p.geometry.boundingBox!); }
  const c = b.getCenter(new THREE.Vector3());
  for (const p of parts) p.geometry.translate(-c.x, placement === "floor" ? -b.min.y : -c.y, -b.min.z);
  return { parts, placement };
}

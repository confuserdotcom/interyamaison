import type * as THREE from "three";

/**
 * The salon's styling chair is a real model in the room set (scripts/rooms/layouts/salon*.json,
 * `station-chair`), built and light-baked once in front of the default mirror. The number of
 * stations follows the number of mirrors, so the studio hides that template and draws one copy
 * under each mirror (CON-128). Copies share the template's geometry and materials: no new upload
 * to the GPU, and they fade in with the rest of the set.
 */
const TEMPLATE = /^station-/;

export const isTemplate = (o: THREE.Object3D) => TEMPLATE.test(o.name);

// one copy per template and mirror position, kept: a new object every render would remount it
const made = new WeakMap<THREE.Object3D, Map<number, THREE.Object3D>>();

/** a copy of the set's station template under each mirror centre `xs` (metres); none if the set has no template */
export function stationCopies(pieces: readonly THREE.Object3D[], xs: readonly number[]): THREE.Object3D[] {
  const t = pieces.find(isTemplate);
  if (!t) return [];
  let byX = made.get(t);
  if (!byX) made.set(t, (byX = new Map()));
  return xs.map((x) => {
    let c = byX.get(x);
    if (!c) {
      c = t.clone(true);
      c.position.x = t.position.x + x;
      byX.set(x, c);
    }
    return c;
  });
}

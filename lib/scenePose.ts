import type { Object3D } from "three";

/**
 * Has anything in the scene moved, turned, changed size or shape, appeared or gone since the last
 * call? Per object it keeps 13 numbers: id, whether it is a shown shadow caster, shape, position,
 * turn, size.
 * `last` holds the previous answer's numbers and is rewritten in place (no garbage per frame).
 * `skip` and what hangs under it are left out: the camera, whose moves change no shadow.
 *
 * Why: the sun's shadow map does not depend on where the camera is. Redrawn on every frame, it
 * costs one draw call per shadow-casting mesh while the camera only turns round the room (CON-114).
 * Reading local transforms (not world matrices) is enough: a parent that moves is itself counted.
 */
export function posed(root: Object3D, last: number[], skip?: Object3D): boolean {
  let n = 0, changed = false;
  const put = (v: number) => {
    if (n >= last.length) { last.push(v); changed = true; }
    else if (last[n] !== v) { last[n] = v; changed = true; }
    n++;
  };
  // `shown`: the object and every parent are visible. Only a shown shadow caster counts: other
  // passes hide meshes for themselves (the mirror hides its own glass while it draws its
  // reflection), and those flips must not read as a change on every frame.
  const walk = (o: Object3D, parentShown: boolean) => {
    if (o === skip) return;
    const shown = parentShown && o.visible;
    const geometry = (o as Object3D & { geometry?: { id: number } }).geometry;
    put(o.id); put(shown && o.castShadow ? 1 : 0); put(geometry?.id ?? -1);
    const { position: p, quaternion: q, scale: s } = o;
    put(p.x); put(p.y); put(p.z);
    put(q.x); put(q.y); put(q.z); put(q.w);
    put(s.x); put(s.y); put(s.z);
    for (const c of o.children) walk(c, shown);
  };
  walk(root, true);
  if (last.length !== n) { last.length = n; changed = true; }
  return changed;
}

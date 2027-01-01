/**
 * The glass tubes of a neon sign as one mesh: each traced stroke
 * (`lib/neonPath.ts`) smoothed into a curve and swept into a round tube
 * lying on the plate, open ends closed with a bead. One geometry, so the
 * whole sign is one draw call. Pure, so it is tested.
 */

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { P2 } from "./neonPath";

/** m: LED neon flex is sold 6 to 16 mm across; the wider ones read as neon from across a room */
export const TUBE_RADIUS = { min: 0.003, max: 0.008 };
/** m: one ring of the tube every 6 mm, smooth enough at arm's length */
const STEP = 0.006;
const SIDES = 10;

/** the tube's radius for strokes `stroke` px wide in a picture `pw` px wide shown `w` m wide */
export function tubeRadius(stroke: number, pw: number, w: number) {
  return Math.min(TUBE_RADIUS.max, Math.max(TUBE_RADIUS.min, (stroke / pw) * w / 2));
}

/** how the picture maps onto the sign: pw×ph pixels shown w×h metres, centred */
export type PicToSign = { pw: number; ph: number; w: number; h: number };

export function tubeGeometry(paths: P2[][], map: PicToSign, r: number): THREE.BufferGeometry {
  const { pw, ph, w, h } = map;
  // the tube's back lies on the plate (z = 0)
  const at = ([x, y]: P2) => new THREE.Vector3((x / pw - 0.5) * w, (0.5 - y / ph) * h, r);
  const parts: THREE.BufferGeometry[] = [];
  // every open end wears the same bead: made once, copied into place
  const bead = new THREE.SphereGeometry(r, SIDES, 4);
  for (const p of paths) {
    if (p.length < 2) continue;
    const a = p[0], b = p.at(-1)!;
    const closed = p.length > 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 2;
    const pts = (closed ? p.slice(0, -1) : p).map(at);
    const curve = new THREE.CatmullRomCurve3(pts, closed, "centripetal");
    const segments = Math.max(2, Math.ceil(curve.getLength() / STEP));
    parts.push(new THREE.TubeGeometry(curve, segments, r, SIDES, closed));
    if (!closed) for (const end of [pts[0], pts.at(-1)!]) parts.push(new THREE.BufferGeometry().copy(bead).translate(end.x, end.y, end.z));
  }
  if (!parts.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([], 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute([], 3));
    return g;
  }
  const g = mergeGeometries(parts)!;
  for (const q of parts) q.dispose();
  return g;
}

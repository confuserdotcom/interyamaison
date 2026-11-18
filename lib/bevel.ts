/**
 * The bevel of a mirror: a narrow chamfer ground into the glass edge, so the
 * flat face drops towards the edge and catches light at an angle. Built as a
 * strip of triangles between the outline and an inset copy of it. Pure, so
 * it is tested; components/studio/MirrorModel.tsx turns it into geometry.
 */

import { offset } from "./mirror";
import type { Pt } from "./sketch";

/** m, how far the chamfer reaches in from the edge */
export const BEVEL_WIDTH = 0.02;
/** m, how much lower the glass is at its very edge than on its flat face */
export const BEVEL_DROP = 0.003;

/**
 * Positions (x, y, z per vertex) and triangle indices for the chamfer.
 * The inner ring sits at z = 0, level with the flat face; the outer ring,
 * on the outline, sits `drop` lower. Triangles face +z.
 */
export function bevelStrip(outline: Pt[], width = BEVEL_WIDTH, drop = BEVEL_DROP) {
  const inner = offset(outline, -width);
  const n = outline.length;
  const positions = new Float32Array(n * 2 * 3);
  outline.forEach(([x, y], i) => positions.set([x, y, -drop], i * 3));
  inner.forEach(([x, y], i) => positions.set([x, y, 0], (n + i) * 3));
  const index: number[] = [];
  // wind each quad so it faces the viewer whatever the outline's direction
  const ccw = signedArea(outline) > 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [o0, o1, i0, i1] = [i, j, n + i, n + j];
    if (ccw) index.push(o0, o1, i1, o0, i1, i0);
    else index.push(o0, i1, o1, o0, i0, i1);
  }
  return { positions, index, inner };
}

function signedArea(pts: Pt[]) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % pts.length];
    s += x * ny - nx * y;
  }
  return s / 2;
}

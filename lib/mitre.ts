/**
 * The mitres of a wood frame (CON-27): a straight moulding is cut at 45 degrees at each corner and
 * the two lengths glued, so the joint shows as a fine line from the inside corner to the outside
 * one, where the grain changes direction. Curved frames (oval, sun, organic) are cut in one piece
 * on the CNC and have none. Pure, so it is tested; MirrorModel.tsx draws the lines.
 */

import type { Pt } from "./sketch";

/** frame outlines built from straight lengths; for a frame that hugs the glass, the glass's shape */
const MITRED = new Set(["rect", "square", "arch", "hex", "oct"]);

export const isMitred = ({ shape, fo }: { shape: string; fo?: string }) => MITRED.has(fo && fo !== "follow" ? fo : shape);

/** radians: the least turn, over one corner, that is a joint rather than a bend (a hexagon turns 60) */
const CORNER = Math.PI / 4;
/** radians: a point turning less than this is on a straight side or a gentle curve */
const STRAIGHT = (8 * Math.PI) / 180;

const turnAt = (a: Pt, b: Pt, c: Pt) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
};

function area(pts: Pt[]) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % pts.length];
    s += x * ny - nx * y;
  }
  return s / 2;
}

/** where a ray from p along d first meets the closed outline, or null */
function hit(p: Pt, d: Pt, pts: Pt[]): Pt | null {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a[0] - p[0], wy = a[1] - p[1];
    const t = (wx * ey - wy * ex) / den, s = (wx * d[1] - wy * d[0]) / den;
    if (t > 1e-6 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best === Infinity ? null : [p[0] + d[0] * best, p[1] + d[1] * best];
}

/**
 * One line per corner of the frame's inside outline, from that corner to the outside outline along
 * the corner's bisector. A corner is a run of points that together turn at least 45 degrees: a
 * rectangle's slightly rounded corner is one, a curve's gentle bend is none.
 */
export function mitres(inner: Pt[], outer: Pt[]): [Pt, Pt][] {
  const n = inner.length;
  if (n < 3) return [];
  const turns = inner.map((p, i) => turnAt(inner[(i - 1 + n) % n], p, inner[(i + 1) % n]));
  // start on a straight point, so no corner is split across the end of the list
  const start = turns.findIndex((t) => Math.abs(t) < STRAIGHT);
  if (start < 0) return [];
  const out: [Pt, Pt][] = [];
  const s = Math.sign(area(inner)) || 1;
  const normal = (a: Pt, b: Pt): Pt => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    // outward: to the right of a counter-clockwise outline
    return [(s * dy) / l, (-s * dx) / l];
  };
  for (let k = 0; k < n; ) {
    const i = (start + k) % n;
    if (Math.abs(turns[i]) < STRAIGHT) { k++; continue; }
    // the run of turning points from i
    let m = 0, sum = 0, top = i;
    while (m < n && Math.abs(turns[(i + m) % n]) >= STRAIGHT) {
      const j = (i + m) % n;
      sum += turns[j];
      if (Math.abs(turns[j]) > Math.abs(turns[top])) top = j;
      m++;
    }
    k += m;
    if (Math.abs(sum) < CORNER) continue;
    const before = inner[(i - 1 + n) % n], first = inner[i];
    const last = inner[(i + m - 1) % n], after = inner[(i + m) % n];
    const a = normal(before, first), b = normal(last, after);
    const bx = a[0] + b[0], by = a[1] + b[1], bl = Math.hypot(bx, by);
    if (bl < 1e-9) continue;
    const p = inner[top];
    const q = hit(p, [bx / bl, by / bl], outer);
    if (q) out.push([p, q]);
  }
  return out;
}

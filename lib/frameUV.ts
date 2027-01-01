/**
 * Texture coordinates for a frame that follow the frame itself: u runs
 * along the outline (so wood grain and brushing turn the corners with the
 * moulding, as on a real frame) and v runs across it. Pure, so it is
 * tested; components/studio/MirrorModel.tsx hands it to ExtrudeGeometry.
 */

import type { Pt } from "./sketch";

/** m of frame covered by one repeat of a texture */
export const TEXTURE_SPAN = 0.6;

export type Along = {
  /** distance along the outline to the point nearest (x, y), and how far from it, both m */
  at: (x: number, y: number) => [number, number];
  /** the outline's length, m */
  length: number;
};

export function along(outline: Pt[]): Along {
  const n = outline.length;
  // each segment laid out flat: its start, its direction, its length and where it begins along the outline
  const S = 6, seg = new Float64Array(n * S);
  let length = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = outline[i], [bx, by] = outline[(i + 1) % n];
    const dx = bx - ax, dy = by - ay;
    seg.set([ax, ay, dx, dy, dx * dx + dy * dy || 1, length], i * S);
    length += Math.hypot(dx, dy);
  }
  // the extrusion asks about the same corner many times (faces share them): answer each once.
  // The key is the point to a micron, both numbers in one
  const seen = new Map<number, [number, number]>();
  const at = (x: number, y: number): [number, number] => {
    const key = Math.round(x * 1e6) * 0x4000000 + Math.round(y * 1e6);
    let r = seen.get(key);
    if (!r) seen.set(key, r = nearest(x, y));
    return r;
  };
  // the best segment so far: the distance to it squared, the place along the outline, its number
  let best = 0, s = 0, k = 0;
  const tryOne = (i: number, x: number, y: number) => {
    const o = i * S, ax = seg[o], ay = seg[o + 1], dx = seg[o + 2], dy = seg[o + 3], l2 = seg[o + 4];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey;
    if (d < best) { best = d; s = seg[o + 5] + t * Math.sqrt(l2); k = i; }
  };
  // the extrusion walks round the outline, so the answer is nearly always
  // next to the last one: look there first, and only search everywhere when
  // the best nearby segment is not a clear local minimum
  let hint = 0;
  const WINDOW = 6;
  const nearest = (x: number, y: number): [number, number] => {
    best = Infinity; s = 0; k = hint;
    for (let j = -WINDOW; j <= WINDOW; j++) tryOne((((hint + j) % n) + n) % n, x, y);
    const edge = Math.abs(((k - hint + n + n / 2) % n) - n / 2) >= WINDOW;
    if (edge || best > 0.12 * 0.12) {
      best = Infinity;
      for (let i = 0; i < n; i++) tryOne(i, x, y);
    }
    hint = k;
    return [s, Math.sqrt(best)];
  };
  return { at, length };
}

/**
 * u for a face's corners. When a face straddles the point where the
 * outline starts and ends, the small values are lifted by one length so
 * the face does not smear the whole texture across itself.
 */
export function unwrap(us: number[], length: number): number[] {
  const lo = Math.min(...us), hi = Math.max(...us);
  return hi - lo > length / 2 ? us.map((u) => (u < length / 2 ? u + length : u)) : us;
}

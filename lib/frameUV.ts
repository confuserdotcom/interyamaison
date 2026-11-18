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
  const start: number[] = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    start.push(length);
    const [ax, ay] = outline[i], [bx, by] = outline[(i + 1) % n];
    length += Math.hypot(bx - ax, by - ay);
  }
  // the extrusion asks about the same corner many times (faces share them): answer each once
  const seen = new Map<string, [number, number]>();
  const at = (x: number, y: number): [number, number] => {
    const key = `${x.toFixed(6)} ${y.toFixed(6)}`;
    const hit = seen.get(key);
    if (hit) return hit;
    const r = nearest(x, y);
    seen.set(key, r);
    return r;
  };
  const toSeg = (i: number, x: number, y: number): [number, number] => {
    const [ax, ay] = outline[i], [bx, by] = outline[(i + 1) % n];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    return [Math.hypot(ax + t * dx - x, ay + t * dy - y), start[i] + t * Math.sqrt(l2)];
  };
  /** the nearest point of the whole outline */
  const full = (x: number, y: number): [number, number, number] => {
    let best = Infinity, s = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const [d, u] = toSeg(i, x, y);
      if (d < best) { best = d; s = u; k = i; }
    }
    return [s, best, k];
  };
  // the extrusion walks round the outline, so the answer is nearly always
  // next to the last one: look there first, and only search everywhere when
  // the best nearby segment is not a clear local minimum
  let hint = 0;
  const WINDOW = 6;
  const nearest = (x: number, y: number): [number, number] => {
    let best = Infinity, s = 0, k = hint;
    for (let j = -WINDOW; j <= WINDOW; j++) {
      const i = (hint + j + n) % n;
      const [d, u] = toSeg(i, x, y);
      if (d < best) { best = d; s = u; k = i; }
    }
    const edge = Math.abs(((k - hint + n + n / 2) % n) - n / 2) >= WINDOW;
    if (edge || best > 0.12) [s, best, k] = full(x, y);
    hint = k;
    return [s, best];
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

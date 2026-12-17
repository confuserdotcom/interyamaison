/**
 * The clear plate of a neon sign, cut round its words: everything within a few centimetres of a
 * tube, the gaps between letters closed, the holes filled, in one piece so it can be hung. Pure, so
 * it is tested. Points are [x, y] in the picture's pixels, y down, like `lib/neonPath.ts`.
 */
import { type P2, simplify, smooth } from "./neonPath";

const FAR = 1e12;

/** squared distance of every cell to the nearest cell where `seed` is 1 (Felzenszwalb and Huttenlocher) */
export function distance2(seed: Uint8Array, w: number, h: number): Float64Array {
  const d = new Float64Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = seed[i] ? 0 : FAR;
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (len: number, at: (i: number) => number) => {
    for (let i = 0; i < len; i++) f[i] = d[at(i)];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = 0;
      for (;;) {
        s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
        if (s > z[k] || k === 0) break;
        k--;
      }
      if (s <= z[k]) { v[k] = q; z[k] = -Infinity; } else { k++; v[k] = q; z[k] = s; }
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[at(q)] = (q - v[k]) ** 2 + f[v[k]]; }
  };
  for (let x = 0; x < w; x++) pass(h, (i) => i * w + x);
  for (let y = 0; y < h; y++) pass(w, (i) => y * w + i);
  return d;
}

/** cells reachable from `start` without leaving `on` */
function flood(on: (i: number) => boolean, w: number, h: number, start: number, seen: Uint8Array) {
  const stack = [start]; let n = 0; seen[start] = 1;
  while (stack.length) {
    const i = stack.pop()!, x = i % w; n++;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && on(j)) { seen[j] = 1; stack.push(j); }
  }
  return n;
}

/** the outline of the lit area that holds the topmost, leftmost lit cell, walked along the cells' edges */
function outline(m: Uint8Array, w: number, h: number): P2[] {
  const lit = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  const first = m.indexOf(1);
  if (first < 0) return [];
  const sx = first % w, sy = Math.floor(first / w);
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  // the two cells ahead of corner (x, y) going in direction d: the left one and the right one
  const ahead = (x: number, y: number, d: number) => d === 0 ? [lit(x, y - 1), lit(x, y)] : d === 1 ? [lit(x, y), lit(x - 1, y)] : d === 2 ? [lit(x - 1, y), lit(x - 1, y - 1)] : [lit(x - 1, y - 1), lit(x, y - 1)];
  const out: P2[] = [];
  let x = sx, y = sy, d = 0;
  do {
    out.push([x, y]);
    x += D[d][0]; y += D[d][1];
    const [left, right] = ahead(x, y, d);
    if (left) d = (d + 3) % 4; else if (!right) d = (d + 1) % 4;
  } while ((x !== sx || y !== sy) && out.length < 8 * w * h);
  return [...out, out[0]];
}

export type Plate = { outline: P2[]; mounts: P2[] };

/**
 * `margin`: how far the plate reaches past the tubes, px. `cell`: the size of the grid it is worked
 * out on, px. `mounts` are four places for the stand-offs, on the plate and clear of the tubes.
 */
export function cutPlate(paths: P2[][], margin: number, cell: number): Plate | null {
  const all = paths.flat();
  if (!all.length) return null;
  const x0 = Math.min(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1]));
  const x1 = Math.max(...all.map((p) => p[0])), y1 = Math.max(...all.map((p) => p[1]));
  const M = margin / cell;
  // words far apart need a longer reach to become one piece; the widest is the whole sign
  for (let reach = M * 1.8; ; reach *= 1.6) {
    const pad = Math.ceil(reach) + 3;
    const w = Math.ceil((x1 - x0) / cell) + 2 * pad + 1, h = Math.ceil((y1 - y0) / cell) + 2 * pad + 1;
    const to = ([x, y]: P2): P2 => [(x - x0) / cell + pad, (y - y0) / cell + pad];
    const seed = new Uint8Array(w * h);
    for (const p of paths) for (let i = 0; i < p.length; i++) {
      const a = to(p[Math.max(0, i - 1)]), b = to(p[i]);
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2));
      for (let s = 0; s <= n; s++) seed[Math.round(a[1] + ((b[1] - a[1]) * s) / n) * w + Math.round(a[0] + ((b[0] - a[0]) * s) / n)] = 1;
    }
    const tube = distance2(seed, w, h);
    // out by `reach`, back in by all but the margin: narrow gaps stay closed
    const outside = new Uint8Array(w * h);
    for (let i = 0; i < outside.length; i++) outside[i] = tube[i] > reach * reach ? 1 : 0;
    const back = distance2(outside, w, h), inset = (reach - M) ** 2;
    const on = new Uint8Array(w * h);
    for (let i = 0; i < on.length; i++) on[i] = back[i] > inset ? 1 : 0;
    // holes: whatever the rim cannot reach
    const air = new Uint8Array(w * h);
    flood((i) => !on[i], w, h, 0, air);
    let area = 0;
    for (let i = 0; i < on.length; i++) { on[i] = air[i] ? 0 : 1; area += on[i]; }
    const piece = flood((i) => on[i] === 1, w, h, on.indexOf(1), new Uint8Array(w * h));
    if (piece < area && reach < Math.max(w, h)) continue;

    const rim = distance2(on.map((v) => 1 - v), w, h);
    const from = ([x, y]: P2): P2 => [(x - pad) * cell + x0, (y - pad) * cell + y0];
    const mounts = ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sy]): P2 => {
      let best = -Infinity, at: P2 = [w / 2, h / 2];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!on[i] || rim[i] < (M * 0.4) ** 2 || tube[i] < (M * 0.45) ** 2) continue;
        const v = (sx * x) / w + (sy * y) / h;
        if (v > best) { best = v; at = [x, y]; }
      }
      return from(at);
    });
    // the walk is along cell edges, half a cell off the cells' centres
    const walk = outline(on, w, h).map(([x, y]): P2 => [x - 0.5, y - 0.5]);
    return { outline: simplify(smooth(smooth(walk, 3), 3), 0.12).map(from), mounts };
  }
}

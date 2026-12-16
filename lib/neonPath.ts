/**
 * The centre lines of a neon sign's tubes, found from the picture of its
 * letters (or of a drawing): the canvas gives pixels, not paths, so the
 * lit strokes are thinned to a line one pixel wide, and that line is
 * followed into polylines the tubes are swept along. Pure, so it is tested;
 * no font-to-path library (CON-218).
 *
 * Masks are row-major, w×h, 1 = lit. Points are [x, y] in pixels, y down.
 */

export type P2 = [number, number];

// the 8 neighbours, clockwise from north: P2..P9 in Zhang-Suen's naming
const DX = [0, 1, 1, 1, 0, -1, -1, -1];
const DY = [-1, -1, 0, 1, 1, 1, 0, -1];

// one buffer for every look round a pixel: thinning looks at every pixel many times, and must stay quick as the client types
const RING = new Uint8Array(8);

function ring(m: Uint8Array, w: number, h: number, x: number, y: number, r: Uint8Array | number[] = [0, 0, 0, 0, 0, 0, 0, 0]) {
  for (let k = 0; k < 8; k++) {
    const nx = x + DX[k], ny = y + DY[k];
    r[k] = nx >= 0 && ny >= 0 && nx < w && ny < h ? m[ny * w + nx] : 0;
  }
  return r;
}

/** how many separate runs of lit neighbours: 1 on a line's end or middle, 3 or more where lines meet */
const crossings = (r: ArrayLike<number>) => {
  let a = 0;
  for (let k = 0; k < 8; k++) if (!r[k] && r[(k + 1) % 8]) a++;
  return a;
};

/** Zhang-Suen thinning: peels the strokes down to a line one pixel wide, keeping their shape and holes */
export function thin(src: Uint8Array, w: number, h: number): Uint8Array {
  const m = src.slice();
  const drop: number[] = [];
  for (let changed = true; changed; ) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      drop.length = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!m[y * w + x]) continue;
        const r = ring(m, w, h, x, y, RING);
        const n = r[0] + r[1] + r[2] + r[3] + r[4] + r[5] + r[6] + r[7];
        if (n < 2 || n > 6 || crossings(r) !== 1) continue;
        // P2·P4·P6 and P4·P6·P8 on the first pass; P2·P4·P8 and P2·P6·P8 on the second
        if (pass === 0 ? r[0] * r[2] * r[4] || r[2] * r[4] * r[6] : r[0] * r[2] * r[6] || r[0] * r[4] * r[6]) continue;
        drop.push(y * w + x);
      }
      for (const i of drop) m[i] = 0;
      if (drop.length) changed = true;
    }
  }
  return m;
}

/** follows a one-pixel-wide line into polylines: one per stretch between ends and meeting points, one per closed loop */
export function trace(m: Uint8Array, w: number, h: number): P2[][] {
  const lit = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  const nodeAt = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!lit(x, y)) continue;
    const r = ring(m, w, h, x, y, RING);
    const n = r[0] + r[1] + r[2] + r[3] + r[4] + r[5] + r[6] + r[7];
    if (n === 1 || crossings(r) >= 3) nodeAt[y * w + x] = 1;
  }
  const seen = new Uint8Array(w * h);
  const used = new Set<string>();
  const edge = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  const paths: P2[][] = [];
  // the next pixel along: straight neighbours before diagonal ones, so a staircase is walked, not skipped
  const ORDER = [0, 2, 4, 6, 1, 3, 5, 7];
  const step = (x: number, y: number, prev: number, start: number, length: number): number => {
    for (const k of ORDER) {
      const nx = x + DX[k], ny = y + DY[k], i = ny * w + nx;
      if (!lit(nx, ny) || i === prev) continue;
      if (nodeAt[i]) { if ((i !== start || length > 2) && !used.has(edge(y * w + x, i))) return i; continue; }
      if (!seen[i]) return i;
    }
    return -1;
  };
  const walk = (start: number, first: number) => {
    const path: P2[] = [[start % w, Math.floor(start / w)]];
    let prev = start, cur = first;
    used.add(edge(start, first));
    while (cur >= 0) {
      const x = cur % w, y = Math.floor(cur / w);
      path.push([x, y]);
      if (nodeAt[cur] && cur !== start) break;
      if (cur === start) break;
      seen[cur] = 1;
      const next = step(x, y, prev, start, path.length);
      if (next >= 0) used.add(edge(cur, next));
      prev = cur; cur = next;
    }
    return path;
  };
  // every stretch that starts at an end or a meeting point
  for (let i = 0; i < w * h; i++) {
    if (!nodeAt[i]) continue;
    seen[i] = 1;
    const x = i % w, y = Math.floor(i / w);
    for (const k of ORDER) {
      const nx = x + DX[k], ny = y + DY[k], j = ny * w + nx;
      if (!lit(nx, ny) || used.has(edge(i, j)) || (!nodeAt[j] && seen[j])) continue;
      paths.push(walk(i, j));
    }
  }
  // what is left has no ends: closed loops (an O, the bowl of an a)
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || seen[i]) continue;
    seen[i] = 1;
    const x = i % w, y = Math.floor(i / w);
    const first = step(x, y, -1, i, 0);
    if (first < 0) continue;
    const loop = walk(i, first);
    const end = loop.at(-1)!;
    if (Math.max(Math.abs(end[0] - x), Math.abs(end[1] - y)) <= 1 && (end[0] !== x || end[1] !== y)) loop.push([x, y]);
    if (loop.length > 2) paths.push(loop);
  }
  return paths;
}

/** Ramer-Douglas-Peucker: the fewest points that stay within `eps` of the line */
export function simplify(p: P2[], eps: number): P2[] {
  if (p.length < 3) return p.slice();
  const [ax, ay] = p[0], [bx, by] = p.at(-1)!;
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = L ? Math.abs(dy * p[i][0] - dx * p[i][1] + bx * ay - by * ax) / L : Math.hypot(p[i][0] - ax, p[i][1] - ay);
    if (d > far) { far = d; at = i; }
  }
  if (far <= eps) return [p[0], p.at(-1)!];
  return [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)];
}

/** the strokes' mean width in pixels: their area over the length of their centre line */
export function strokeWidth(mask: Uint8Array, skeleton: Uint8Array) {
  let lit = 0, line = 0;
  for (let i = 0; i < mask.length; i++) { lit += mask[i]; line += skeleton[i]; }
  return line ? lit / line : 0;
}

const length = (p: P2[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const near = (a: P2, b: P2) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) <= 1;

/**
 * The tubes of a lit mask, ready to sweep: thinned, traced, the short
 * stubs thinning leaves at the corners of thick strokes cut off, stretches
 * that meet two by two joined into one tube, and simplified.
 * `stroke` is the width of the strokes in pixels; 0 when it is not known
 * (a drawing), and then it is measured: lit area over centre-line length.
 */
export function tubePaths(src: Uint8Array, w: number, h: number, stroke = 0): P2[][] {
  return traceTubes(src, w, h, stroke).paths;
}

/** `tubePaths`, with the stroke width it used (measured when not given), so the caller need not thin twice */
export function traceTubes(src: Uint8Array, w: number, h: number, stroke = 0): { paths: P2[][]; stroke: number } {
  const sk = thin(src, w, h);
  if (stroke <= 0) stroke = strokeWidth(src, sk);
  let paths = trace(sk, w, h);
  const degree = (q: P2) => {
    let n = 0;
    for (let k = 0; k < 8; k++) { const x = q[0] + DX[k], y = q[1] + DY[k]; if (x >= 0 && y >= 0 && x < w && y < h && sk[y * w + x]) n++; }
    return n;
  };
  // a stub: one free end, its other end on another line, shorter than the stroke is wide
  const ends = (p: P2[]) => [p[0], p.at(-1)!];
  const touches = (q: P2, self: P2[]) => paths.some((o) => o !== self && ends(o).some((e) => near(e, q)));
  paths = paths.filter((p) => {
    const free = ends(p).filter((e) => degree(e) === 1).length;
    return !(free === 1 && ends(p).some((e) => touches(e, p)) && length(p) < stroke * 1.2);
  });
  // join two stretches that meet with nothing else there: one smooth tube round the corner
  for (let joined = true; joined; ) {
    joined = false;
    outer: for (let a = 0; a < paths.length; a++) for (let b = a + 1; b < paths.length; b++) {
      for (const [ea, eb] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
        const pa = ea ? paths[a] : paths[a].slice().reverse();
        const pb = eb ? paths[b].slice().reverse() : paths[b];
        const qa = pa.at(-1)!, qb = pb[0];
        if (!near(qa, qb)) continue;
        if (paths.some((o, i) => i !== a && i !== b && ends(o).some((e) => near(e, qa) || near(e, qb)))) continue;
        if (paths[a] === paths[b]) continue;
        paths[a] = [...pa, ...(qa[0] === qb[0] && qa[1] === qb[1] ? pb.slice(1) : pb)];
        paths.splice(b, 1);
        joined = true;
        break outer;
      }
    }
  }
  return { paths: paths.map((p) => simplify(p, 0.75)).filter((p) => length(p) >= Math.max(2, stroke * 0.5)), stroke };
}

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
  let sk = thin(src, w, h);
  if (stroke <= 0) stroke = strokeWidth(src, sk);
  // a loop narrower than the tube cannot be bent: closed, it is one stroke, not a knot (CON-275)
  const closed = closePinholes(src, w, h, stroke * stroke * 0.6);
  if (closed) { src = closed; sk = thin(src, w, h); }
  let paths = trace(sk, w, h);
  const degree = (q: P2) => {
    let n = 0;
    for (let k = 0; k < 8; k++) { const x = q[0] + DX[k], y = q[1] + DY[k]; if (x >= 0 && y >= 0 && x < w && y < h && sk[y * w + x]) n++; }
    return n;
  };
  // a stub: one free end, its other end on another line. Where strokes join, the ink is wider than one
  // stroke and thinning runs a short line out towards each of its corners: that line ends inside the
  // round of ink at the join, give or take. A real stroke reaches well out of it (CON-275).
  const ends = (p: P2[]) => [p[0], p.at(-1)!];
  const touches = (q: P2, self: P2[]) => paths.some((o) => o !== self && ends(o).some((e) => near(e, q)));
  const depth = Math.max(stroke * 3, 4);
  /** px: the ink's half width at a point, looking no further than `depth` */
  const half = ([cx, cy]: P2) => {
    let best = depth * depth;
    const R = Math.ceil(depth);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = x * x + y * y, px = cx + x, py = cy + y;
      if (d < best && (px < 0 || py < 0 || px >= w || py >= h || !src[py * w + px])) best = d;
    }
    return Math.sqrt(best);
  };
  paths = paths.filter((p) => {
    const [a, b] = ends(p), fa = degree(a) === 1, fb = degree(b) === 1;
    if (fa === fb) return true;
    const tip = fa ? a : b, root = fa ? b : a;
    if (length(p) >= stroke * 2.2 || !touches(root, p)) return true;
    return Math.hypot(tip[0] - root[0], tip[1] - root[1]) + half(tip) > half(root) + stroke * 0.55;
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
  // thinning eats the tips of strokes: each free end runs on, the way its line was going and keeping to the
  // middle of the ink, until the tube's round tip reaches the end of the letter (CON-275)
  const runOn = (p: P2[], self: P2[]): P2[] => {
    const out = [...p], back = Math.max(3, Math.round(stroke * 0.8));
    for (let steps = 0; steps < stroke * 4; steps++) {
      const e = out.at(-1)!, o = out[Math.max(0, out.length - 1 - back)], L = Math.hypot(e[0] - o[0], e[1] - o[1]);
      if (L < 1) break;
      const ux = (e[0] - o[0]) / L, uy = (e[1] - o[1]) / L;
      const lit = (x: number, y: number) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && !!src[Y * w + X]; };
      // the round tip is a little over half a stroke long: stop when it would leave the ink
      if (!lit(e[0] + ux * (stroke * 0.5 + 1), e[1] + uy * (stroke * 0.5 + 1))) break;
      // how far the ink reaches on either side, to drift back to its middle
      const side = (k: number) => { let n = 0; while (n < stroke && lit(e[0] + ux - uy * k * (n + 1), e[1] + uy + ux * k * (n + 1))) n++; return n; };
      const off = Math.max(-0.5, Math.min(0.5, (side(1) - side(-1)) / 4));
      const q: P2 = [e[0] + ux - uy * off, e[1] + uy + ux * off];
      // run into a tube already there: the end was a join after all
      if (paths.some((t) => t !== self && t.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < stroke * 0.4))) break;
      out.push(q);
    }
    return out;
  };
  // before they run on: an end that reaches a separate dash must not make it look as if it had its tube
  const tube = (p: P2[]) => length(p) >= Math.max(2, stroke * 0.5);
  const core = paths.filter(tube);
  paths = paths.map((p) => {
    const loose = (e: P2) => degree(e) === 1 && !touches(e, p);
    const tail = loose(p.at(-1)!), head = loose(p[0]);
    const q = tail ? runOn(p, p) : p;
    return head ? runOn(q.slice().reverse(), p).reverse() : q;
  });
  const tubes = paths.map((p) => simplify(smooth(p, stroke * 0.35), 0.35)).filter(tube);
  return { paths: [...tubes, ...dots(src, w, h, stroke, core)], stroke };
}

/** the mask with every enclosed dark patch smaller than `area` px lit; null when there is none */
function closePinholes(src: Uint8Array, w: number, h: number, area: number): Uint8Array | null {
  const seen = new Uint8Array(w * h);
  let out: Uint8Array | null = null;
  for (let i = 0; i < src.length; i++) {
    if (src[i] || seen[i]) continue;
    const patch = [i];
    let edge = false;
    seen[i] = 1;
    for (let k = 0; k < patch.length; k++) {
      const j = patch[k], x = j % w, y = (j - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      for (const n of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) {
        if (n >= 0 && n < src.length && !src[n] && !seen[n]) { seen[n] = 1; patch.push(n); }
      }
    }
    if (!edge && patch.length < area) { out ??= src.slice(); for (const j of patch) out[j] = 1; }
  }
  return out;
}

/**
 * Irons out the pixel steps of a traced line, so the tube bends like glass: each point moves to the
 * mean of its neighbours within `reach` px. The ends stay where they are, and a loop stays closed.
 */
export function smooth(p: P2[], reach: number): P2[] {
  const k = Math.round(reach);
  if (k < 1 || p.length < 5) return p;
  const closed = p.length > 8 && near(p[0], p.at(-1)!);
  const n = closed ? p.length - 1 : p.length;
  const out = p.slice(0, n).map((q, i): P2 => {
    // near a free end the window shrinks, so the end itself does not move
    const r = closed ? Math.min(k, n >> 2) : Math.min(k, i, n - 1 - i);
    if (r < 1) return q;
    let x = 0, y = 0;
    for (let j = i - r; j <= i + r; j++) { const o = p[(j + n) % n]; x += o[0]; y += o[1]; }
    return [x / (2 * r + 1), y / (2 * r + 1)];
  });
  if (closed) out.push(out[0]);
  return out;
}

/**
 * The dots: an i, a j, the points of an Arabic letter. Thinning shrinks a round blob to a pixel or
 * two, too short to be a tube, so they were dropped, and in Arabic that makes another word
 * (بيتي without its dots). Every lit blob no tube runs through becomes a short tube of its own.
 */
function dots(src: Uint8Array, w: number, h: number, stroke: number, tubes: P2[][]): P2[][] {
  const blob = new Int32Array(w * h);
  const found: { n: number; x: number; y: number; xx: number; yy: number; xy: number }[] = [];
  const stack: number[] = [];
  for (let i = 0; i < src.length; i++) {
    if (!src[i] || blob[i]) continue;
    const id = found.push({ n: 0, x: 0, y: 0, xx: 0, yy: 0, xy: 0 });
    const b = found[id - 1];
    blob[i] = id; stack.push(i);
    while (stack.length) {
      const j = stack.pop()!, x = j % w, y = (j - x) / w;
      b.n++; b.x += x; b.y += y; b.xx += x * x; b.yy += y * y; b.xy += x * y;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k], ny = y + DY[k], o = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && src[o] && !blob[o]) { blob[o] = id; stack.push(o); }
      }
    }
  }
  const lit = new Set<number>();
  for (const t of tubes) for (const [x, y] of t) {
    // smoothing may leave a point just off its own blob: look round it
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = Math.round(x) + dx, ny = Math.round(y) + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) lit.add(blob[ny * w + nx]);
    }
  }
  return found.flatMap((b, i): P2[][] => {
    // a speck in a photographed drawing is not a dot
    if (lit.has(i + 1) || b.n < Math.max(4, stroke * stroke * 0.3)) return [];
    const cx = b.x / b.n, cy = b.y / b.n;
    const xx = b.xx / b.n - cx * cx, yy = b.yy / b.n - cy * cy, xy = b.xy / b.n - cx * cy;
    // along the blob's longer side; its length there less the round ends the tube adds
    const a = Math.atan2(2 * xy, xx - yy) / 2;
    const long = Math.sqrt(Math.max(0, (xx + yy) / 2 + Math.hypot((xx - yy) / 2, xy))) * 4;
    const half = Math.max(1, (long - stroke) / 2);
    return [[[cx - Math.cos(a) * half, cy - Math.sin(a) * half], [cx + Math.cos(a) * half, cy + Math.sin(a) * half]]];
  });
}

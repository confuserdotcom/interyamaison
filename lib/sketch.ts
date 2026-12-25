// Hand-drawn geometry: every line on the site is built from points that are
// jittered with a seeded random, then joined with a smooth curve. Same seed,
// same drawing, so the server and the browser agree.

export type Pt = [number, number];

const f = (n: number) => Math.round(n * 10) / 10;

export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Catmull-Rom through the points, written as cubic béziers. */
export function spline(pts: Pt[], closed = false): string {
  const n = pts.length;
  if (n < 2) return "";
  const g = (i: number) =>
    closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(
      p2[0] - (p3[0] - p1[0]) / 6
    )} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? d + "Z" : d;
}

export function jitter(pts: Pt[], amp: number, seed: number): Pt[] {
  const r = rng(seed);
  return pts.map(([x, y]) => [x + (r() - 0.5) * 2 * amp, y + (r() - 0.5) * 2 * amp]);
}

/** Points to a wobbly path. */
export function wob(pts: Pt[], seed = 1, amp = 1.4, closed = false): string {
  return spline(jitter(pts, amp, seed), closed);
}

export function mix(a: Pt[], b: Pt[], t: number): Pt[] {
  return a.map(([x, y], i) => [x + (b[i][0] - x) * t, y + (b[i][1] - y) * t]);
}

export const translate = (pts: Pt[], dx: number, dy: number): Pt[] =>
  pts.map(([x, y]) => [x + dx, y + dy]);

export const scale = (pts: Pt[], s: number, cx: number, cy: number): Pt[] =>
  pts.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);

export function rotate(pts: Pt[], deg: number, cx: number, cy: number): Pt[] {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}

/** n points spread evenly along a polyline, by length. */
export function resample(pts: Pt[], n: number, closed = false): Pt[] {
  const src = closed ? [...pts, pts[0]] : pts;
  const acc = [0];
  for (let i = 1; i < src.length; i++)
    acc.push(acc[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1]));
  const total = acc[acc.length - 1];
  const out: Pt[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const at = (total * i) / (closed ? n : n - 1);
    while (j < src.length - 1 && acc[j] < at) j++;
    const span = acc[j] - acc[j - 1] || 1;
    const t = (at - acc[j - 1]) / span;
    out.push([
      src[j - 1][0] + (src[j][0] - src[j - 1][0]) * t,
      src[j - 1][1] + (src[j][1] - src[j - 1][1]) * t,
    ]);
  }
  return out;
}

export function line(a: Pt, b: Pt): Pt[] {
  const steps = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24));
  return Array.from({ length: steps + 1 }, (_, i) => [
    a[0] + ((b[0] - a[0]) * i) / steps,
    a[1] + ((b[1] - a[1]) * i) / steps,
  ]);
}

export function poly(corners: Pt[], closed = false): Pt[] {
  const out: Pt[] = [];
  const m = closed ? corners.length : corners.length - 1;
  for (let i = 0; i < m; i++) {
    const seg = line(corners[i], corners[(i + 1) % corners.length]);
    out.push(...(i === m - 1 && !closed ? seg : seg.slice(0, -1)));
  }
  return out;
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 8): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt;
  });
}

// Closed shapes all start at the top centre and run clockwise, with the same
// number of points, so any one can turn into any other.

export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 72): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const th = (i / n) * Math.PI * 2;
    return [cx + Math.sin(th) * rx, cy - Math.cos(th) * ry] as Pt;
  });
}

/** `steps`: segments per rounded corner; a small corner needs few, a capsule's whole round end needs many */
export function rect(cx: number, cy: number, w: number, h: number, r = 0, n = 72, steps = 8): Pt[] {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  return resample(
    [
      [cx, y0],
      ...arc(x1 - r, y0 + r, r, -90, 0, steps),
      ...arc(x1 - r, y1 - r, r, 0, 90, steps),
      ...arc(x0 + r, y1 - r, r, 90, 180, steps),
      ...arc(x0 + r, y0 + r, r, 180, 270, steps),
    ],
    n,
    true
  );
}

/** a pill: straight sides and two half circles across the narrow side, upright or lying */
export const capsule = (cx: number, cy: number, w: number, h: number, n = 72): Pt[] => rect(cx, cy, w, h, Math.min(w, h) / 2, n, 48);

/** a wavy mirror's proportions, as parts of its narrow side (the atelier's Vague, 70 × 170 cm) */
export const WAVY = { depth: 0.115, wave: 0.34, corner: 0.14, sag: 0.025 } as const;

/**
 * A wavy mirror, drawn after the atelier's Vague: deep round waves along the two long sides,
 * crest to trough about a ninth of the width, each wave about a third of the width long; the
 * short sides softly curved, not wavy; rounded corners. The same on the left and the right,
 * deterministic, and it fills the w × h box exactly, upright or lying. Units do not matter: every
 * size is a part of the narrow side. The light and the frame smooth it where they cannot follow
 * a wave that tight (lib/glow.ts `fair`), the way an LED strip or a moulding would.
 */
export function wavy(cx: number, cy: number, w: number, h: number, n = 72): Pt[] {
  const lying = w > h;
  const a = lying ? h : w, b = lying ? w : h;
  const rc = a * WAVY.corner, sag = a * WAVY.sag, depth = a * WAVY.depth, xr = a / 2 - rc;
  const yTop = -b / 2 + sag + rc, yEnd = b / 2 - sag - rc;
  const waves = Math.max(2, Math.round((yEnd - yTop) / (a * WAVY.wave)));
  // the long side: a crest where it meets each corner, `waves` troughs between
  const side = (t: number) => a / 2 - (depth / 2) * (1 - Math.cos(2 * Math.PI * waves * t));
  // the short side: up and down by `sag` with no slope at its middle nor at the corners
  const top = (x: number) => -b / 2 + (sag * (1 - Math.cos((Math.PI * Math.abs(x)) / xr))) / 2;
  const arc = (ox: number, oy: number, a0: number, a1: number): Pt[] =>
    Array.from({ length: 25 }, (_, i) => { const t = ((a0 + ((a1 - a0) * i) / 24) * Math.PI) / 180; return [ox + rc * Math.cos(t), oy + rc * Math.sin(t)]; });
  const along = (k: number, f: (t: number) => Pt): Pt[] => Array.from({ length: k + 1 }, (_, i) => f(i / k));
  // clockwise on screen (y down) from the top centre, as every closed shape here
  let raw: Pt[] = [
    ...along(40, (t) => [t * xr, top(t * xr)]),
    ...arc(xr, yTop, -90, 0),
    ...along(400, (t) => [side(t), yTop + t * (yEnd - yTop)]),
    ...arc(xr, yEnd, 0, 90),
    ...along(80, (t) => [xr - 2 * t * xr, -top(xr - 2 * t * xr)]),
    ...arc(-xr, yEnd, 90, 180),
    ...along(400, (t) => [-side(t), yEnd - t * (yEnd - yTop)]),
    ...arc(-xr, yTop, 180, 270),
    ...along(40, (t) => [-xr + t * xr, top(-xr + t * xr)]),
  ];
  if (lying) {
    // turned a quarter round, clockwise, then started again from the top centre
    raw = raw.map(([x, y]): Pt => [-y, x]);
    const start = raw.reduce((best, p, i) => (p[1] < 0 && Math.abs(p[0]) < Math.abs(raw[best][0]) ? i : best), raw.findIndex((p) => p[1] < 0));
    raw = [...raw.slice(start), ...raw.slice(0, start)];
  }
  // fitted after resampling, so the n points themselves touch every side of the box
  const pts = resample(raw, n, true);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return pts.map(([x, y]): Pt => [cx + ((x - x0) / (x1 - x0) - 0.5) * w, cy + ((y - y0) / (y1 - y0) - 0.5) * h]);
}

export function arch(cx: number, cy: number, w: number, h: number, n = 72): Pt[] {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  return resample(
    [
      ...arc(cx, y0 + w / 2, w / 2, -90, 0, 18),
      [x1, y1],
      [x0, y1],
      ...arc(cx, y0 + w / 2, w / 2, 180, 270, 18),
    ],
    n,
    true
  );
}

export function blob(cx: number, cy: number, rx: number, ry: number, n = 72, seed = 7): Pt[] {
  const r = rng(seed);
  const a1 = r() * 6.28, a2 = r() * 6.28;
  return Array.from({ length: n }, (_, i) => {
    const th = (i / n) * Math.PI * 2;
    const k = 1 + 0.09 * Math.sin(2 * th + a1) + 0.06 * Math.sin(3 * th + a2);
    return [cx + Math.sin(th) * rx * k, cy - Math.cos(th) * ry * k] as Pt;
  });
}

export function sun(cx: number, cy: number, r: number, n = 72): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const th = (i / n) * Math.PI * 2;
    const k = 1 + 0.085 * Math.cos(12 * th);
    return [cx + Math.sin(th) * r * k, cy - Math.cos(th) * r * k] as Pt;
  });
}

/** half a circle, its straight side on the left, against the slats */
export function halfMoon(cx: number, cy: number, w: number, h: number, n = 72): Pt[] {
  const x0 = cx - w / 2;
  return resample(Array.from({ length: 97 }, (_, i) => { const a = (i / 96 - 0.5) * Math.PI; return [x0 + w * Math.cos(a), cy + (h / 2) * Math.sin(a)] as Pt; }), n, true);
}

/** a pebble stood on end: narrow at the top, wide at the bottom; to be fitted in a box */
export const drop = (n = 72): Pt[] => Array.from({ length: n }, (_, i) => {
  const t = (i / n) * Math.PI * 2;
  return [Math.sin(t) * (1 - 0.3 * Math.cos(t)), -Math.cos(t)] as Pt;
});

/** a wide free shape with soft lobes, never the same twice round; to be fitted in a box */
export const cloud = (n = 72): Pt[] => Array.from({ length: n }, (_, i) => {
  const t = (i / n) * Math.PI * 2, k = 1 + 0.1 * Math.cos(3 * t + 0.6) + 0.07 * Math.cos(5 * t + 2.1);
  return [Math.sin(t) * 1.5 * k, -Math.cos(t) * k] as Pt;
});

export function sparkle(x: number, y: number, r: number): Pt[] {
  const q = r * 0.24;
  return [
    [x, y - r], [x + q, y - q], [x + r, y], [x + q, y + q],
    [x, y + r], [x - q, y + q], [x - r, y], [x - q, y - q],
  ];
}

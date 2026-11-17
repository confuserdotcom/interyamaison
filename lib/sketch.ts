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

export function rect(cx: number, cy: number, w: number, h: number, r = 0, n = 72): Pt[] {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  return resample(
    [
      [cx, y0],
      ...arc(x1 - r, y0 + r, r, -90, 0),
      ...arc(x1 - r, y1 - r, r, 0, 90),
      ...arc(x0 + r, y1 - r, r, 90, 180),
      ...arc(x0 + r, y0 + r, r, 180, 270),
    ],
    n,
    true
  );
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

export function sparkle(x: number, y: number, r: number): Pt[] {
  const q = r * 0.24;
  return [
    [x, y - r], [x + q, y - q], [x + r, y], [x + q, y + q],
    [x, y + r], [x - q, y + q], [x - r, y], [x - q, y - q],
  ];
}

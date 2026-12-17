// Small shapes a neon sign can carry beside its words (CON-266). Each is an outline the atelier bends
// in the same tube as the letters. The ids are in links and orders: append, never rename.

export const neonIcons = ["heart", "moon", "star", "bolt", "crescent"] as const;
export type NeonIcon = (typeof neonIcons)[number];
/** where the shape sits: after the words (the usual), or before them, in reading order */
export const neonIconAts = ["end", "start"] as const;
export type NeonIconAt = (typeof neonIconAts)[number];

/** how wide the shape is next to the words, in letters: it counts in the sign's height like this many */
export const ICON_CHARS = 1.3;

/** a point in the shape's box: 0 to 1 across, 0 to 1 down */
type P = [number, number];
/** one closed outline, as straight segments fine enough for a tube */
export type Outline = P[];

const bezier = (a: P, b: P, c: P, d: P, n = 16): P[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n, u = 1 - t;
    return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
  });

const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 40): P[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

function heart(): Outline[] {
  const s: P = [0.5, 0.93];
  return [[s, ...bezier(s, [0.14, 0.66], [0.02, 0.46], [0.02, 0.3]), ...bezier([0.02, 0.3], [0.02, 0.12], [0.16, 0.04], [0.29, 0.04]),
    ...bezier([0.29, 0.04], [0.41, 0.04], [0.48, 0.12], [0.5, 0.22]), ...bezier([0.5, 0.22], [0.52, 0.12], [0.59, 0.04], [0.71, 0.04]),
    ...bezier([0.71, 0.04], [0.84, 0.04], [0.98, 0.12], [0.98, 0.3]), ...bezier([0.98, 0.3], [0.98, 0.46], [0.86, 0.66], s)]];
}

/** a crescent opening to the right: the outer circle, back along an inner one shifted right */
function moon(cx = 0.5, cy = 0.5, r = 0.46): Outline[] {
  const d = r * 0.48, r2 = r * 0.82;
  // where the two circles cross
  const x = (d * d + r * r - r2 * r2) / (2 * d), y = Math.sqrt(Math.max(0, r * r - x * x));
  const a = Math.atan2(y, x), b = Math.atan2(y, x - d);
  return [[...arc(cx, cy, r, a, 2 * Math.PI - a), ...arc(cx + d, cy, r2, 2 * Math.PI - b, b)]];
}

function star(cx = 0.5, cy = 0.53, r = 0.48): Outline[] {
  return [Array.from({ length: 11 }, (_, i): P => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r;
    return [cx + q * Math.cos(a), cy + q * Math.sin(a)];
  })];
}

function bolt(): Outline[] {
  return [[[0.62, 0.02], [0.2, 0.56], [0.47, 0.56], [0.36, 0.98], [0.8, 0.42], [0.53, 0.42], [0.66, 0.02], [0.62, 0.02]]];
}

/** a crescent and a star, as on a Ramadan sign */
function crescent(): Outline[] {
  return [...moon(0.4, 0.54, 0.4), ...star(0.77, 0.3, 0.23)];
}

/** the shape's outlines in its 0-to-1 box */
export function iconOutlines(icon: NeonIcon): Outline[] {
  switch (icon) {
    case "heart": return heart();
    case "moon": return moon();
    case "star": return star();
    case "bolt": return bolt();
    case "crescent": return crescent();
  }
}

/** the length of the shape's tube, in shape heights: what it adds to the sign's tube */
export function iconTube(icon: NeonIcon): number {
  return iconOutlines(icon).reduce((sum, o) => sum + o.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - o[i][0], p[1] - o[i][1]), 0), 0);
}

/**
 * Where the light comes from in each pass of the many-light photo (components/studio/lightPhoto.ts).
 * The photo is the average of many plain drawings, each lit by ONE shadow-casting light: a point of
 * the sun's disc, a point of the fill, or one direction of the light that fills the room. Averaged,
 * the hard shadows become the soft ones a real room has. Pure, so it is tested.
 */
export type V3 = [number, number, number];
export type Sample = { kind: "sun" | "fill" | "dome"; dir: V3; /** 1 / the share of passes of this kind */ weight: number };

/** the i-th value (from 0) of the Halton sequence in `base`: evenly spread numbers in 0..1 */
export function halton(i: number, base: number): number {
  let f = 1, r = 0;
  for (let k = i + 1; k > 0; k = Math.floor(k / base)) { f /= base; r += f * (k % base); }
  return r;
}

const norm = (v: V3): V3 => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** evenly over the whole sphere */
export function onSphere(u: number, v: number): V3 {
  const y = 1 - 2 * u, r = Math.sqrt(Math.max(0, 1 - y * y)), a = 2 * Math.PI * v;
  return [r * Math.cos(a), y, r * Math.sin(a)];
}

/** evenly over a disc `spread` wide (the tangent of its half angle) round the direction `to` */
export function inCone(to: V3, spread: number, u: number, v: number): V3 {
  const d = norm(to);
  const a = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), b = cross(d, a);
  const r = spread * Math.sqrt(u), t = 2 * Math.PI * v, x = r * Math.cos(t), y = r * Math.sin(t);
  return norm([0, 1, 2].map((i) => d[i] + a[i] * x + b[i] * y) as V3);
}

/** half angle's tangent: the sun is blurred by the sky round it; the fill is a whole wall's bounce */
const SUN_SPREAD = 0.03, FILL_SPREAD = 0.5;

/** The light of every pass: 1 in 4 the sun (when it is up), 1 in 8 the fill, the rest the room. */
export function schedule(n: number, sun: V3 | null, fill: V3): Sample[] {
  const kinds = Array.from({ length: n }, (_, i): Sample["kind"] => (i % 4 === 1 && sun ? "sun" : i % 8 === 3 ? "fill" : "dome"));
  const count = { sun: 0, fill: 0, dome: 0 };
  for (const k of kinds) count[k]++;
  const at = { sun: 0, fill: 0, dome: 0 };
  return kinds.map((kind) => {
    const i = at[kind]++, u = (i + 0.5) / count[kind], v = halton(i, 2);
    const dir = kind === "dome" ? onSphere(u, v) : inCone(kind === "sun" ? sun! : fill, kind === "sun" ? SUN_SPREAD : FILL_SPREAD, u, v);
    return { kind, dir, weight: n / count[kind] };
  });
}

/** linear light coming from one direction of the room's glow: the panels of Scene.tsx's <Environment>, seen from the origin */
export function glow(d: V3): V3 {
  const hit = (axis: 0 | 1 | 2, at: number, b: 0 | 1 | 2, b0: number, b1: number, c: 0 | 1 | 2, c0: number, c1: number) => {
    const t = at / d[axis];
    return Number.isFinite(t) && t > 0 && d[b] * t >= b0 && d[b] * t <= b1 && d[c] * t >= c0 && d[c] * t <= c1;
  };
  if (hit(1, 4, 0, -4, 4, 2, -1, 5)) return [2, 2, 2];
  if (hit(0, -4, 1, 0.1, 3.1, 2, -1, 5)) return [1.2, 1.05, 0.86]; // #fff1dc x 1.2
  if (hit(0, 4, 1, 0.1, 3.1, 2, -1, 5)) return [0.51, 0.57, 0.62]; // #dfeaf2 x 0.7
  // from below comes what a wooden floor gives back, warm
  if (d[1] < -0.1) return [0.3, 0.21, 0.13];
  return [0.205, 0.184, 0.159]; // #7d776f
}

/** how long the lit drawings may take, ms, and how many are worth making */
const BUDGET_MS = 6000, FEWEST = 48, MOST = 192;

/** How many lights for a device that needs `passMs` per drawing: as many as fit the time, never so few that shadows show steps. */
export const samplesFor = (passMs: number) => 8 * Math.round(Math.min(MOST, Math.max(FEWEST, BUDGET_MS / Math.max(1, passMs))) / 8);

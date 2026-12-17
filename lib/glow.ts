/**
 * The glow a back-lit mirror throws on its wall: brightest right behind the
 * edge, fading smoothly outwards along the mirror's own outline (an arch
 * glows as an arch, not as a rectangle). Built as a band of rings, each
 * ring a copy of the outline pushed out a little further, with the
 * strength stored per vertex. Pure, so it is tested.
 */

import { area, offset } from "./mirror";
import type { Pt } from "./sketch";

/** m: the band starts hidden behind the mirror and reaches this far past the edge */
export const GLOW_INSIDE = 0.03;
export const GLOW_REACH = 0.26;

/** strength at distance d from the edge (negative = behind the mirror), 1 at the edge, 0 at the reach */
export function glowAt(d: number, reach = GLOW_REACH): number {
  if (d <= 0) return 1;
  if (d >= reach) return 0;
  // light from a strip falls off fast near it, slowly further out; the last
  // term pulls the tail exactly to zero so there is no visible rim
  const k = 5 / reach;
  return (Math.exp(-k * d) - Math.exp(-k * reach)) / (1 - Math.exp(-k * reach));
}

export function glowBand(edge: Pt[], rings = 10, reach = GLOW_REACH) {
  const n = edge.length;
  // rings closer together near the edge, where the light changes fastest
  const ds = Array.from({ length: rings }, (_, r) => (r === rings - 1 ? reach : -GLOW_INSIDE + (reach + GLOW_INSIDE) * (r / (rings - 1)) ** 1.6));
  // light on the wall sweeps through a wave tighter than its reach (CON-158)
  const outline = fair(edge, ds);
  const positions = new Float32Array(rings * n * 3);
  const strength = new Float32Array(rings * n);
  ds.forEach((d, r) => {
    offset(outline, d).forEach(([x, y], i) => positions.set([x, y, 0], (r * n + i) * 3));
    strength.fill(glowAt(d, reach), r * n, (r + 1) * n);
  });
  return { positions, strength, index: ringIndex(positions, n, rings), ds };
}

/**
 * A light's strength per vertex, as white with the strength in alpha. The materials premultiply, so
 * the light that lands is the same as with the strength in the colour. But the corner shading (N8AO)
 * leaves out whatever a see-through layer covers, by its alpha: with alpha 1 up to the band's rim the
 * shading came back at once there, a visible circle on the wall (CON-288). Now it returns as the light fades.
 */
export function lightColors(strength: Float32Array): Float32Array {
  const out = new Float32Array(strength.length * 4).fill(1);
  strength.forEach((k, i) => { out[i * 4 + 3] = k; });
  return out;
}

/**
 * How bright the LEDs read, as multiples of their colour. The view's glow
 * pass only blooms what is brighter than 1.6, so:
 * - the wall wash behind the mirror never blooms: it is light on a wall, not
 *   a lamp, and in daylight it is a faint warm tint at the edge, as a real
 *   back-lit mirror looks with the room lit;
 * - the front strip blooms only in the evening, softly, and only along its
 *   core: pushed harder, the whole band clipped to a flat white tube (CON-129);
 * - `room` is the light a front-lit mirror throws into the room (the basin,
 *   the counter, the wall around it), as a lamp. By day the sun outshines it.
 */
export const BLOOM_FROM = 1.6;
export function ledLevels(evening: boolean, night = 0) {
  // deep in the night the LEDs carry the room alone: they read stronger still
  return evening
    ? { halo: 1.05 + 0.45 * night, strip: 1.9 + 0.3 * night, stripGlow: 0.26 + 0.12 * night, room: 0.6 + 0.8 * night }
    : { halo: 0.35, strip: 1.25, stripGlow: 0.1, room: 0 };
}

/**
 * A band between rings of the outline at distances `ds` from its edge
 * (negative = inside), each ring with its own strength. Built as a strip of
 * quads ring to ring, so it never fills the middle the way a shape with a
 * hole can when the triangulation fails.
 */
export function ringBand(outline: Pt[], rings: [d: number, k: number][]) {
  const n = outline.length;
  const positions = new Float32Array(rings.length * n * 3);
  const strength = new Float32Array(rings.length * n);
  rings.forEach(([d, k], r) => {
    offset(outline, d).forEach(([x, y], i) => positions.set([x, y, 0], (r * n + i) * 3));
    strength.fill(k, r * n, (r + 1) * n);
  });
  return { positions, strength, index: ringIndex(positions, n, rings.length) };
}

/** the area of a band wound the wrong way: where it folds over itself, in m² */
export function folded(b: { positions: Float32Array; index: number[] }): number {
  let neg = 0;
  for (let t = 0; t < b.index.length; t += 3) neg += Math.max(0, -triArea(b.positions, b.index[t], b.index[t + 1], b.index[t + 2]));
  return neg;
}

/** under a square millimetre in all: too small to see */
const UNSEEN = 1e-6;

/**
 * The outline a band at distances `ds` from the edge is built on: the outline itself when the
 * band lies flat, else a copy smoothed just enough that it does (a wave tighter than the band is
 * deep, CON-158). An LED strip or a glow cannot follow such a wave either; they sweep through it.
 * Every shape whose bands already lie flat keeps its exact outline.
 */
export function fair(outline: Pt[], ds: number[]): Pt[] {
  // rings in order from the outside in, each once: a band is checked as it is built
  const rings = [...new Set(ds)].sort((a, b) => b - a).map((d): [number, number] => [d, 1]);
  const flat = (o: Pt[]) => folded(ringBand(o, rings)) < UNSEEN;
  if (flat(outline)) return outline;
  const size = area(outline);
  let o = outline, done = 0, out = outline;
  for (const passes of [2, 4, 8, 16, 32, 64, 128, 256, 512]) {
    for (; done < passes; done++) o = o.map((p, i) => {
      const a = o[(i - 1 + o.length) % o.length], c = o[(i + 1) % o.length];
      return [(a[0] + 2 * p[0] + c[0]) / 4, (a[1] + 2 * p[1] + c[1]) / 4];
    });
    // smoothing also shrinks a shape: grown back to its own area, round its centre, it only softens
    const k = Math.sqrt(size / Math.max(area(o), 1e-12));
    const cx = o.reduce((s, p) => s + p[0], 0) / o.length, cy = o.reduce((s, p) => s + p[1], 0) / o.length;
    out = o.map(([x, y]): Pt => [cx + (x - cx) * k, cy + (y - cy) * k]);
    if (flat(out)) return out;
  }
  return out;
}

/**
 * The front light: a frosted band set in from the edge, the way front-lit
 * mirrors are made (the silvering is sanded off along a line and the LEDs
 * shine through it). Distances in metres from the mirror's edge.
 */
export const FRONT_BAND: [number, number] = [-0.035, -0.06];
/**
 * The band's own light across its width: frosted glass diffuses the LEDs, so
 * it is brightest along the middle and softer towards both edges, not a flat
 * stripe with hard sides.
 */
export const FRONT_STRIP: [number, number][] = [[FRONT_BAND[0], 0.55], [(FRONT_BAND[0] + FRONT_BAND[1]) / 2, 1], [FRONT_BAND[1], 0.55]];
/** the soft light the band spreads into the glass on each side */
export const FRONT_GLOW: [number, number][] = [[-0.018, 0], [FRONT_BAND[0], 1], [FRONT_BAND[1], 1], [-0.08, 0]];

/**
 * The triangles joining each ring to the next, wound to face +z (towards
 * the room). Wound the other way they face the wall: the camera skips them
 * as back faces, and only the mirror's reflection (which flips the winding)
 * drew them, as a blocky copy.
 */
function ringIndex(positions: Float32Array, n: number, rings: number): number[] {
  const index: number[] = [];
  let area = 0;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = r * n + i, b = r * n + j, c = (r + 1) * n + j, d = (r + 1) * n + i;
      index.push(a, b, c, a, c, d);
    }
  }
  for (let t = 0; t < index.length; t += 3) area += triArea(positions, index[t], index[t + 1], index[t + 2]);
  if (area < 0) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
  return index;
}

/** the signed area of a triangle seen from +z: positive when wound anticlockwise */
export function triArea(p: Float32Array, a: number, b: number, c: number): number {
  return ((p[b * 3] - p[a * 3]) * (p[c * 3 + 1] - p[a * 3 + 1]) - (p[b * 3 + 1] - p[a * 3 + 1]) * (p[c * 3] - p[a * 3])) / 2;
}

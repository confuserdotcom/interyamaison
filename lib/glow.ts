/**
 * The glow a back-lit mirror throws on its wall: brightest right behind the
 * edge, fading smoothly outwards along the mirror's own outline (an arch
 * glows as an arch, not as a rectangle). Built as a band of rings, each
 * ring a copy of the outline pushed out a little further, with the
 * strength stored per vertex. Pure, so it is tested.
 */

import { offset } from "./mirror";
import type { Pt } from "./sketch";

/** m: the band starts hidden behind the mirror and reaches this far past the edge */
export const GLOW_INSIDE = 0.03;
export const GLOW_REACH = 0.32;

/** strength at distance d from the edge (negative = behind the mirror), 1 at the edge, 0 at the reach */
export function glowAt(d: number, reach = GLOW_REACH): number {
  if (d <= 0) return 1;
  if (d >= reach) return 0;
  // light from a strip falls off fast near it, slowly further out; the last
  // term pulls the tail exactly to zero so there is no visible rim
  const k = 5 / reach;
  return (Math.exp(-k * d) - Math.exp(-k * reach)) / (1 - Math.exp(-k * reach));
}

export function glowBand(outline: Pt[], rings = 10, reach = GLOW_REACH) {
  const n = outline.length;
  // rings closer together near the edge, where the light changes fastest
  const ds = Array.from({ length: rings }, (_, r) => (r === rings - 1 ? reach : -GLOW_INSIDE + (reach + GLOW_INSIDE) * (r / (rings - 1)) ** 1.6));
  const positions = new Float32Array(rings * n * 3);
  const strength = new Float32Array(rings * n);
  ds.forEach((d, r) => {
    offset(outline, d).forEach(([x, y], i) => positions.set([x, y, 0], (r * n + i) * 3));
    strength.fill(glowAt(d, reach), r * n, (r + 1) * n);
  });
  const index: number[] = [];
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = r * n + i, b = r * n + j, c = (r + 1) * n + j, d = (r + 1) * n + i;
      index.push(a, b, c, a, c, d);
    }
  }
  return { positions, strength, index, ds };
}

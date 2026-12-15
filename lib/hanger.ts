/**
 * What a wall mirror hangs on (CON-217): a rail screwed across its back near the top, resting on
 * a steel pin in the wall. Both sit in the stand-off gap between the mirror and the wall, so from
 * the front nothing shows; from the side, in the close-up, and when the mirror swings on its pin,
 * they do. A floor mirror leans on the wall and has neither. Pure, so it is tested; drawn by
 * components/studio/MirrorModel.tsx.
 */
import type { MountId } from "./mirror";
import type { Pt } from "./sketch";

/** m: the rail's height and how far it stands off the mirror's back */
export const RAIL_HEIGHT = 0.03, RAIL_DEPTH = 0.012;
/** m: the pin the rail rests on sits this far below the rail's top edge */
export const HOOK_BELOW = 0.008;
/** m: kept between the rail's ends and the outline, so no corner peeks past a curved top */
const MARGIN = 0.012;
/** m: where the scan down from the top starts and how fine it steps */
const STEP = 0.004;

/**
 * The stretch of the level line at `y` that lies inside the outline, around the middle (x = 0),
 * or null when the line misses it.
 */
export function chordAt(pts: Pt[], y: number): [number, number] | null {
  const xs: number[] = [];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
  }
  xs.sort((a, b) => a - b);
  // the inside stretches are every other pair; take the one round the middle, else the widest
  let best: [number, number] | null = null;
  for (let k = 0; k + 1 < xs.length; k += 2) {
    const c: [number, number] = [xs[k], xs[k + 1]];
    if (c[0] <= 0 && c[1] >= 0) return c;
    if (!best || c[1] - c[0] > best[1] - best[0]) best = c;
  }
  return best;
}

/** m: kept clear above and below the rail too, so its corners never reach a curved edge */
const PAD = 0.008;

/** half the width the level band from `y` down to `y - RAIL_HEIGHT` leaves free around the middle */
function room(pts: Pt[], y: number): number {
  let half = Infinity;
  for (const yy of [y + PAD, y, y - RAIL_HEIGHT / 2, y - RAIL_HEIGHT, y - RAIL_HEIGHT - PAD]) {
    const c = chordAt(pts, yy);
    if (!c || c[0] > 0 || c[1] < 0) return 0;
    half = Math.min(half, -c[0], c[1]);
  }
  return half - MARGIN;
}

export type Hanger = {
  /** m, the rail's length across */
  width: number;
  /** m, the rail's top edge, in the outline's own coordinates (its centre is 0) */
  top: number;
  /** m, the pin's height, in the same coordinates */
  hook: number;
};

/**
 * The rail and pin for a mirror of outline `pts` (metres, centred), or null for a floor mirror.
 * The rail is about 40 % of the mirror's width, 6 to 40 cm, as high as the shape lets it sit while
 * staying wholly behind the glass: right under a straight top, lower under a round or pointed one.
 */
export function hanger(mount: MountId, pts: Pt[]): Hanger | null {
  if (mount !== "wall" || pts.length < 3) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), top = Math.max(...ys), bottom = Math.min(...ys);
  const want = Math.min(0.4, Math.max(0.06, w * 0.4)) / 2;
  const at = (y: number, half: number): Hanger => ({ width: half * 2, top: y, hook: y - HOOK_BELOW });
  for (let y = top - MARGIN; y - RAIL_HEIGHT - PAD > bottom; y -= STEP) {
    const half = room(pts, y);
    if (half >= want) return at(y, want);
    // a very pointed top: past its top quarter, settle for a shorter rail, never under 6 cm
    if (half >= 0.03 && top - y > (top - bottom) * 0.25) return at(y, half);
  }
  return null;
}

/**
 * The stand-off's shadow gap: the 2 cm between a hung mirror and its wall keeps the room's light
 * off the wall right round the mirror, so a soft dark rim shows there from the front. Drawn as a
 * band along the outline (lib/glow.ts glowBand) that multiplies the wall's colour.
 */
/** m: how far past the mirror's edge the rim fades out, and how far down it falls (light comes from above) */
export const SHADOW_REACH = 0.05, SHADOW_DROP = 0.006;
/** how much of the wall's light is lost right at the edge */
export const SHADOW_DEPTH = 0.38;
/** the factor the wall is multiplied by, for a band strength `k` (1 at the edge, 0 at the reach) */
export const standoffShade = (k: number) => 1 - SHADOW_DEPTH * Math.min(1, Math.max(0, k));

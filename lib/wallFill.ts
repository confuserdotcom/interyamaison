import { clamp, smooth } from "./scrollScene";

/**
 * The living-room wall: the order things go up as the reader scrolls past the
 * drawing. The sunburst mirror first, in the middle, then the painting on the
 * left, the one on the right, and last the two measuring guides from the tips
 * (two thirds of the sofa, centre at about 1.50 m).
 */
export const WALL_STEPS = ["sun", "left", "right", "guides"] as const;

// progress at which the first piece starts, between one piece starting and
// the next, and how long one piece takes to settle. On a phone the drawing is
// short, so the whole scroll range is short too: the steps sit further apart
// there, or the easing lets them all arrive at once.
const WIDE = { first: 0.03, gap: 0.12, len: 0.15 };
const NARROW = { first: 0.03, gap: 0.2, len: 0.12 };
export const wallTiming = (narrow: boolean) => (narrow ? NARROW : WIDE);

/** how far each step has gone up, 0 (not there) to 1 (in place), for a scroll progress */
export function wallTargets(p: number, narrow = false): number[] {
  const { first, gap, len } = wallTiming(narrow);
  return WALL_STEPS.map((_, i) => smooth(clamp((p - (first + i * gap)) / len)));
}

/** the progress at which every piece is in place */
export const wallDone = (narrow = false) => {
  const { first, gap, len } = wallTiming(narrow);
  return first + (WALL_STEPS.length - 1) * gap + len;
};
export const WALL_DONE = wallDone();

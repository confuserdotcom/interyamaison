import { clamp, smooth } from "./scrollScene";

/**
 * The living-room wall: the order things go up as the reader scrolls past the
 * drawing. The sunburst mirror first, in the middle, then the painting on the
 * left, the one on the right, and last the two measuring guides from the tips
 * (two thirds of the sofa, centre at about 1.50 m).
 */
export const WALL_STEPS = ["sun", "left", "right", "guides"] as const;

const FIRST = 0.03; // progress at which the first piece starts to go up
const GAP = 0.12; // between one piece starting and the next
const LEN = 0.15; // how long one piece takes to settle

/** how far each step has gone up, 0 (not there) to 1 (in place), for a scroll progress */
export function wallTargets(p: number): number[] {
  return WALL_STEPS.map((_, i) => smooth(clamp((p - (FIRST + i * GAP)) / LEN)));
}

/** the progress at which every piece is in place */
export const WALL_DONE = FIRST + (WALL_STEPS.length - 1) * GAP + LEN;

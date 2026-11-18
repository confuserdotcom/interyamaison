/**
 * Shared maths for the drawings that move with the scroll (bathroom lights,
 * living-room wall). Pure, so it can be tested without a browser.
 */

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => x * x * (3 - 2 * x);

/**
 * How far the reader has scrolled past the drawing, 0 to 1: 0 when its top
 * enters at the bottom of the screen, 1 when its bottom reaches 45% of the
 * screen. Measured on the drawing, not the section, so every step happens
 * while the drawing is on screen.
 */
export function scrollProgress(top: number, height: number, viewport: number): number {
  const start = viewport; // top at the bottom edge
  const end = viewport * 0.45 - height; // bottom at 45% of the screen
  if (start <= end) return 1;
  return clamp((start - top) / (start - end));
}

/**
 * One animation step: the shown value closes in on its target with a time
 * constant of `tau` seconds, whatever the frame rate (30 fps phone, 120 Hz
 * screen), so a fast flick still shows the change over about a second. It
 * snaps to the target once within 0.002.
 */
export function approach(shown: number, target: number, dt: number, tau = 0.32): number {
  const next = target + (shown - target) * Math.exp(-Math.max(0, dt) / tau);
  return Math.abs(target - next) < 0.002 ? target : next;
}

/**
 * Steps that start one after the other: step i rises from 0 to 1 between
 * `first + i * gap` and that plus `len`, eased.
 */
export function stagger(p: number, n: number, first: number, gap: number, len: number): number[] {
  return Array.from({ length: n }, (_, i) => smooth(clamp((p - (first + i * gap)) / len)));
}

/** seconds between two animation frames, capped so a hidden tab coming back does not jump */
export const frameDt = (now: number, last: number) => Math.min(0.1, Math.max(0, (now - last) / 1000));

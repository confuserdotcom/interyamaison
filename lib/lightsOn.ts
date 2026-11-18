/**
 * The maths behind the bathroom "Lights on" drawing, kept pure so it can be
 * tested without a browser.
 */

import type { ToneId } from "./mirror";

export type Rgb = [number, number, number];

/**
 * The tones in the order the drawing shows them, cool to warm. The labels
 * ("Froide|Neutre|Chaude"), the colours below and the links all follow this
 * order; toneIds in mirror.ts is ordered differently, so never index by it.
 */
export const LIGHT_TONES: readonly ToneId[] = ["cool", "neutral", "warm"];

/** glow colour for each of LIGHT_TONES */
export const TONE_RGB: Rgb[] = [[198, 222, 255], [255, 241, 214], [255, 196, 120]];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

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
 * What the scroll asks for: the light fades in over the first 70% of the
 * progress, eased so it starts gently; the tone moves from cool to warm over
 * the last quarter.
 */
export function scrollTargets(p: number): { on: number; tone: number } {
  return { on: smooth(clamp((p - 0.02) / 0.68)), tone: clamp((p - 0.74) / 0.24) };
}

/** a tone position 0..1 (cool, neutral, warm) as a colour */
export function toneColor(t: number): Rgb {
  const [a, b, k] = t < 0.5 ? [TONE_RGB[0], TONE_RGB[1], t * 2] : [TONE_RGB[1], TONE_RGB[2], (t - 0.5) * 2];
  return a.map((v, i) => Math.round(v + (b[i] - v) * clamp(k))) as Rgb;
}

/** the tone index (0 cool, 1 neutral, 2 warm) closest to a position */
export const toneIndex = (t: number) => Math.round(clamp(t) * 2);

/**
 * One animation frame: the shown value moves a share of the way to its
 * target, so a fast flick of the thumb still shows the light coming up over
 * about a second instead of jumping.
 */
export function approach(shown: number, target: number, rate = 0.05): number {
  const next = shown + (target - shown) * rate;
  return Math.abs(target - next) < 0.002 ? target : next;
}

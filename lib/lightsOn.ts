/**
 * The maths behind the bathroom "Lights on" drawing, kept pure so it can be
 * tested without a browser.
 */

import type { ToneId } from "./mirror";
import { approach, clamp, scrollProgress, smooth } from "./scrollScene";

export { approach, scrollProgress };

export type Rgb = [number, number, number];

/**
 * The tones in the order the drawing shows them, cool to warm. The labels
 * ("Froide|Neutre|Chaude"), the colours below and the links all follow this
 * order; toneIds in mirror.ts is ordered differently, so never index by it.
 */
export const LIGHT_TONES: readonly ToneId[] = ["cool", "neutral", "warm"];

/** glow colour for each of LIGHT_TONES */
export const TONE_RGB: Rgb[] = [[198, 222, 255], [255, 241, 214], [255, 196, 120]];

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

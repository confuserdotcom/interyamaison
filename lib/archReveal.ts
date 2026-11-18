import { clamp, smooth } from "./scrollScene";

/**
 * "Through the arch": the showroom photo seen through an arch that widens
 * with the scroll until it fills the screen. Pure maths.
 */

/**
 * 0 until the photo's top has come a fifth of the way up the screen (so the
 * reader sees the narrow arch before it moves), 1 when its top reaches 10%
 * from the top, which leaves the easing room to settle while the photo
 * still fills the screen.
 */
export const ARCH_FROM = 0.8, ARCH_TO = 0.15;
export const archProgress = (top: number, viewport: number) =>
  clamp((viewport * ARCH_FROM - top) / (viewport * (ARCH_FROM - ARCH_TO)));

/** the arch's width at the start, as a share of the photo's width: wider on a narrow phone screen */
export const startWidth = (w: number) => (w < 600 ? 0.62 : 0.34);

/**
 * The clip for a progress `p` on a `w` × `h` photo: an arch (round top, flat
 * bottom) that opens out to the full rectangle, and the zoom of the photo
 * behind it, which settles from 1.12 to 1.
 */
export function archClip(p: number, w: number, h: number) {
  const e = smooth(clamp(p));
  const width = w * (startWidth(w) + (1 - startWidth(w)) * e);
  const side = (w - width) / 2;
  const top = h * 0.12 * (1 - e);
  // the top stays a full half-circle most of the way, then flattens into the corners
  const radius = (width / 2) * (1 - smooth(clamp((e - 0.55) / 0.45)));
  return {
    side, top, radius, scale: 1.12 - 0.12 * e,
    css: `inset(${top.toFixed(1)}px ${side.toFixed(1)}px 0px ${side.toFixed(1)}px round ${radius.toFixed(1)}px ${radius.toFixed(1)}px 0px 0px)`,
  };
}

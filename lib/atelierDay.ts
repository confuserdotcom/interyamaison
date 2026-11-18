import { clamp } from "./scrollScene";

/**
 * "A day at the atelier": the six scenes slide sideways like a film strip
 * while a clock runs from 8 h to 18 h. Pure maths, tested without a browser.
 */
export const DAY_START = 8;
export const DAY_END = 18;

/**
 * The strip is held on screen (sticky) while the page scrolls past its
 * section: progress runs from 0 when the section's top reaches the top of the
 * screen to 1 when its bottom reaches the bottom.
 */
export function dayProgress(top: number, height: number, viewport: number): number {
  const run = height - viewport;
  return run <= 0 ? 1 : clamp(-top / run);
}

/**
 * How much page scroll the strip holds for: its slide distance divided by
 * `SPEED`, so the strip moves a little faster than the page, never slower.
 */
export const SPEED = 1.25;
export const holdFor = (track: number, view: number) => Math.max(0, track - view) / SPEED;

/** how far left the track moves, in px: none at 0, its last scene flush with the right edge at 1 */
export const trackShift = (p: number, track: number, view: number) => -Math.max(0, track - view) * clamp(p);

/** the time on the clock, in hours */
export const hourAt = (p: number) => DAY_START + (DAY_END - DAY_START) * clamp(p);

/** the clock's hands, in degrees clockwise from 12 */
export function hands(hour: number) {
  return { hour: ((hour % 12) / 12) * 360, minute: (hour % 1) * 360 };
}

/** the hour as people write it: "8 h", "18 h" in French; "8 am", "6 pm" in English */
export function hourLabel(hour: number, lang: "fr" | "en") {
  const h = Math.floor(hour);
  if (lang === "fr") return `${h} h`;
  return `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
}

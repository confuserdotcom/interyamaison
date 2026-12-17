// How a lit neon moves over time, one function per effect (CON-260, CON-265). Pure, so the studio
// and the tests agree. Every effect is one the atelier can wire with a controller: a single-colour
// tube only gets brighter or dimmer; only the colour-changing tube changes colour.
import type { NeonFx } from "./fonts";

const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** s: one breath of the pulse, slow enough to live with */
export const PULSE_S = 3.2;
/** how bright a pulsing sign is at `t` seconds, 1 = full. It breathes, it never goes out. */
export function pulseLevel(t: number) {
  const x = 0.5 + 0.5 * Math.cos((2 * Math.PI * t) / PULSE_S);
  return 0.4 + 0.6 * smooth(x);
}

/** s: the studio switches a flickering sign on again this often, so the client sees it start */
export const FLICKER_S = 9;
/** the stutter of a tube starting: on and off, closer and closer, then steady: [start, end) in s */
const STUTTER: [number, number][] = [[0.08, 0.14], [0.3, 0.34], [0.52, 0.66], [0.78, 0.84], [0.95, 1.3], [1.36, 9]];
/** how bright a flickering sign is at `t` seconds: dark, a few stutters, then full and still */
export function flickerLevel(t: number) {
  const x = ((t % FLICKER_S) + FLICKER_S) % FLICKER_S;
  return STUTTER.some(([a, b]) => x >= a && x < b) ? 1 : 0.04;
}

/** s: one fade out and back in */
export const FADE_S = 7;
/** how bright a fading sign is at `t` seconds: full, a slow fall to nearly dark, a slow rise */
export function fadeLevel(t: number) {
  const x = ((t % FADE_S) + FADE_S) % FADE_S / FADE_S;
  // full for the first third, then down and up again over the rest
  return x < 0.3 ? 1 : 0.03 + 0.97 * smooth(Math.abs(Math.cos(((x - 0.3) / 0.7) * Math.PI)));
}
/** on the colour-changing tube: which colour the fade is on; it moves on only while the sign is dark */
export function fadeStep(t: number) {
  return Math.floor((t + FADE_S * 0.35) / FADE_S);
}

/** s: the words write themselves, hold, go dark, and start again */
export const WRITE_S = { draw: 2.6, hold: 3.2, dark: 0.7 } as const;
const WRITE_TOTAL = WRITE_S.draw + WRITE_S.hold + WRITE_S.dark;
/** how far along the words the light has reached at `t` seconds, 0 to 1 (then 1 while it holds; -0 dark) */
export function writeProgress(t: number) {
  const x = ((t % WRITE_TOTAL) + WRITE_TOTAL) % WRITE_TOTAL;
  if (x < WRITE_S.draw) return x / WRITE_S.draw;
  return x < WRITE_S.draw + WRITE_S.hold ? 1 : 0;
}

/** the light of a sign with effect `fx` at `t` seconds: its brightness, and how far a written sign has got */
export function neonLight(fx: NeonFx, t: number): { level: number; progress: number } {
  switch (fx) {
    case "pulse": return { level: pulseLevel(t), progress: 1 };
    case "flicker": return { level: flickerLevel(t), progress: 1 };
    case "fade": return { level: fadeLevel(t), progress: 1 };
    case "write": return { level: 1, progress: writeProgress(t) };
    default: return { level: 1, progress: 1 };
  }
}

// The letterings a neon can be bent in. A tube has the same width all along, so each is a hand that
// writes with even strokes: a headline serif, thick and thin, made poor tubes (CON-260). In Arabic a
// pen style also loses the filled heads of its letters, and the word reads wrong: "ruqaa" was Aref
// Ruqaa, bent مرحبا without the head of its م, and is Vibes since CON-271. Trace a new face before adding it.
// The ids are in links, saved designs and orders: never rename one. The files are in app/fonts/neon,
// tied to these ids in components/neon/faces.ts.

export const neonFonts = ["script", "signature", "loop", "romance", "retro", "natural", "sans", "serif", "arabic", "ruqaa"] as const;
export type NeonFont = (typeof neonFonts)[number];

export const isArabicFont = (f: NeonFont) => f === "arabic" || f === "ruqaa";

/** how the light behaves; what the atelier must fit a controller for */
export const neonFx = ["steady", "pulse", "glitter"] as const;
export type NeonFx = (typeof neonFx)[number];

/** s: one breath of the pulse, slow enough to live with */
export const PULSE_S = 3.2;
/** how bright a pulsing sign is at `t` seconds, 1 = full. It breathes, it never goes out. */
export function pulseLevel(t: number) {
  const x = 0.5 + 0.5 * Math.cos((2 * Math.PI * t) / PULSE_S);
  return 0.4 + 0.6 * x * x * (3 - 2 * x);
}

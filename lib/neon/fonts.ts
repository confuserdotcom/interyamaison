// The letterings a neon can be bent in. A tube has the same width all along, so each is a hand that
// writes with even strokes: a headline serif, thick and thin, made poor tubes (CON-260). In Arabic a
// pen style also loses the filled heads of its letters, and the word reads wrong: "ruqaa" was Aref
// Ruqaa, bent مرحبا without the head of its م, and is Vibes since CON-271. Trace a new face before
// adding it: scripts/e2e/neon-letters.mjs reads every letter, then run scripts/neon-metrics.mjs. "script" was
// Damion, a fat brush whose g became a q, and is Borel since CON-275.
// The ids are in links, saved designs and orders: never rename one. The files are in app/fonts/neon,
// tied to these ids in components/neon/faces.ts.

export const neonFonts = ["script", "signature", "loop", "romance", "retro", "natural", "sans", "serif", "arabic", "ruqaa"] as const;
export type NeonFont = (typeof neonFonts)[number];

export const isArabicFont = (f: NeonFont) => f === "arabic" || f === "ruqaa";

/** how the light behaves; what the atelier must fit a controller for */
// flicker, fade and write came later (CON-265): append, never reorder, the ids are in links and orders
export const neonFx = ["steady", "pulse", "glitter", "flicker", "fade", "write"] as const;
export type NeonFx = (typeof neonFx)[number];

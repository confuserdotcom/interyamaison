import type { Product } from "./catalog";

/**
 * The colours the catalogue filters by. Each piece names its finishes its own way ("Chêne clair",
 * "Bois naturel", "Laiton brossé"); a visitor thinks in fewer: light wood, dark wood, brass, black, white, or a colour.
 */
export const TONES = [
  { id: "bois-clair", label: { fr: "Bois clair", en: "Light wood" }, swatch: "#c9a77c" },
  { id: "bois-fonce", label: { fr: "Bois foncé", en: "Dark wood" }, swatch: "#6e4a33" },
  { id: "laiton", label: { fr: "Laiton", en: "Brass" }, swatch: "#ae8a52" },
  { id: "noir", label: { fr: "Noir", en: "Black" }, swatch: "#2a2522" },
  { id: "blanc", label: { fr: "Blanc", en: "White" }, swatch: "#f6f2ea" },
  { id: "couleur", label: { fr: "En couleur", en: "Colours" }, swatch: "linear-gradient(135deg, #e87a9a, #6fa8c9 55%, #9caf88)" },
] as const;
export type Tone = (typeof TONES)[number]["id"];

/** in this order: "noyer noir" is a wood before it is a black */
const NAMED: [RegExp, Tone][] = [
  [/walnut|noyer|smoked|fum[eé]/i, "bois-fonce"], [/oak|ch[eê]ne|natural|naturel|bois/i, "bois-clair"], [/brass|laiton|gold|dor[eé]|\bor\b/i, "laiton"],
  [/black|noir/i, "noir"], [/white|blanc/i, "blanc"],
];

/** the colours a piece comes in; a light's tone (an LED mirror) is not the colour of the piece */
export function tonesOf(p: Pick<Product, "finishes">): Tone[] {
  const found = (p.finishes ?? []).flatMap((f): Tone[] => {
    const name = `${f.id} ${f.label.fr} ${f.label.en}`;
    if (/\bled\b/i.test(name)) return [];
    return [NAMED.find(([r]) => r.test(name))?.[1] ?? "couleur"];
  });
  return [...new Set(found)];
}

// A few real pieces priced before and after a rate change, so the owner sees what a change means
// for a customer. Every price comes from priceFor (house rule): there is no formula here.

import { DEFAULT_SPEC } from "@/lib/mirror";
import { type PriceConfig, type Rates, priceFor } from "./pricing";
import { defaultPiece } from "./pieces";
import type { Family } from "./rateEdit";

export type Example = { id: string; family: Family; label: { fr: string; en: string }; config: PriceConfig };

export const EXAMPLES: Example[] = [
  { id: "mirror-80x120", family: "mirror", label: { fr: "Miroir 80 × 120 cm", en: "Mirror 80 × 120 cm" },
    config: { from: "studio", spec: { ...DEFAULT_SPEC, width: 80, height: 120 } } },
  { id: "mirror-round-70", family: "mirror", label: { fr: "Miroir rond 70 cm", en: "Round mirror 70 cm" },
    config: { from: "studio", spec: { ...DEFAULT_SPEC, shape: "round", width: 70, height: 70 } } },
  { id: "mirror-round-in-square", family: "mirror", label: { fr: "Miroir rond dans un cadre carré 90 cm, chêne", en: "Round mirror in a 90 cm square frame, oak" },
    config: { from: "studio", spec: { ...DEFAULT_SPEC, shape: "round", frame: "oak", fo: "square", pm: 10, width: 90, height: 90 } } },
  { id: "neon-90", family: "neon", label: { fr: "Néon 90 cm", en: "Neon 90 cm" }, config: { from: "studio", spec: defaultPiece("neon") } },
  { id: "neon-90-rgb", family: "neon", label: { fr: "Néon 90 cm, couleurs RVB", en: "Neon 90 cm, RGB" },
    config: { from: "studio", spec: { ...(defaultPiece("neon") as Extract<ReturnType<typeof defaultPiece>, { kind: "neon" }>), color: "rgb" } } },
  { id: "art-60x80", family: "art", label: { fr: "Tableau 60 × 80 cm, cadre laiton", en: "Artwork 60 × 80 cm, brass frame" }, config: { from: "studio", spec: defaultPiece("art") } },
  { id: "art-60x80-bare", family: "art", label: { fr: "Tableau 60 × 80 cm, sans cadre", en: "Artwork 60 × 80 cm, no frame" },
    config: { from: "studio", spec: { ...(defaultPiece("art") as Extract<ReturnType<typeof defaultPiece>, { kind: "art" }>), frame: "none" } } },
  { id: "wood-120x240", family: "wood", label: { fr: "Mur en tasseaux 120 × 240 cm", en: "Slat wall 120 × 240 cm" }, config: { from: "studio", spec: defaultPiece("wood") } },
  { id: "wood-120x240-led", family: "wood", label: { fr: "Mur en tasseaux 120 × 240 cm, avec LED", en: "Slat wall 120 × 240 cm, with LED" },
    config: { from: "studio", spec: { ...(defaultPiece("wood") as Extract<ReturnType<typeof defaultPiece>, { kind: "wood" }>), led: true } } },
  { id: "paper-10", family: "wallpaper", label: { fr: "Papier peint 10 m², posé", en: "Wallpaper 10 m², hung" }, config: { from: "studio", spec: defaultPiece("wallpaper") } },
  { id: "paper-10-bare", family: "wallpaper", label: { fr: "Papier peint 10 m², sans pose", en: "Wallpaper 10 m², not hung" },
    config: { from: "studio", spec: { ...(defaultPiece("wallpaper") as Extract<ReturnType<typeof defaultPiece>, { kind: "wallpaper" }>), hanging: false } } },
];

export type ExampleResult = { id: string; family: Family; label: { fr: string; en: string }; before: number; after: number };

/** the price of one piece in each set of rates (a made-to-measure estimate, in dirhams) */
export function priceExamples(before: Rates, after: Rates): ExampleResult[] {
  return EXAMPLES.map((e) => ({ id: e.id, family: e.family, label: e.label, before: priceFor(e.config, before).unit, after: priceFor(e.config, after).unit }));
}

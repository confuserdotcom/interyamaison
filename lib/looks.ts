import type { Wood } from "./boiserie";
import type { ToneId } from "./mirror";
import type { FrameId, Locale } from "./site";

/**
 * The ambiance pictures (public/ambiance, CON-450): generated pictures, not photographs of delivered work (docs/shop-setup.md). Each set
 * shows one scene in several finishes with the same framing, so a finish can fade into another in place.
 * A light other than warm exists on the brass frame only: frame and light are picked apart.
 */
export const LOOK_SIZE = { entree: [1344, 756], tv: [1024, 1024], mirror: [895, 1120] } as const;

export const lookShapes = ["round", "arch", "capsule", "organic"] as const;
export type LookShape = (typeof lookShapes)[number];
export const lookFrames = ["brass", "oak", "walnut", "black"] as const satisfies readonly FrameId[];
/** the mirrors photographed under each light */
export const litShapes = ["capsule", "round"] as const satisfies readonly LookShape[];
export type LitShape = (typeof litShapes)[number];
export const lookTones = ["warm", "neutral", "cool"] as const satisfies readonly ToneId[];

/** the walls photographed, and the finishes they come in */
export const lookWorks = ["entree", "tv"] as const;
export const lookWoods = ["walnut", "oak", "white", "black"] as const satisfies readonly Wood[];
export type LookWood = (typeof lookWoods)[number];
export const wallLook = (work: (typeof lookWorks)[number], wood: LookWood) => `/ambiance/${work}-${wood}.webp`;
export const frameLook = (shape: LookShape, frame: FrameId) => `/ambiance/mirror-${shape}-${frame}.webp`;
export const lightLook = (shape: LitShape, tone: ToneId) => (tone === "warm" ? frameLook(shape, "brass") : `/ambiance/mirror-${shape}-${tone}.webp`);

/** woodwork shown in one finish, on the woodwork page */
export const WOOD_LOOKS: { src: string; alt: Record<Locale, string> }[] = [
  { src: "/ambiance/wood-mouldings.webp", alt: { fr: "Entrée en moulures blanches", en: "Entrance in white mouldings" } },
  { src: "/ambiance/wood-screen.webp", alt: { fr: "Claustra en noyer, découpé d’un motif", en: "Walnut screen cut with a pattern" } },
  { src: "/ambiance/wood-detail.webp", alt: { fr: "Tasseaux de noyer et laiton, de près", en: "Walnut slats and brass, close up" } },
];

/** every picture the pages can ask for */
export const allLooks = () => [
  ...lookWorks.flatMap((w) => lookWoods.map((v) => wallLook(w, v))),
  ...lookShapes.flatMap((s) => lookFrames.map((f) => frameLook(s, f))),
  ...litShapes.flatMap((s) => lookTones.map((t) => lightLook(s, t))),
  ...WOOD_LOOKS.map((l) => l.src),
];

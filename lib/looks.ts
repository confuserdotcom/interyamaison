import { type Panel, type Wood, type Work, panels } from "./boiserie";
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
export const lookFrames = ["brass", "silver", "black"] as const satisfies readonly FrameId[];
export type LookFrame = (typeof lookFrames)[number];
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

/** one living room, its back wall in each style */
export const styleLook = (panel: Panel) => `/ambiance/style-${panel}.webp`;
/** every piece in a picture: twelve, so the rows are full three across and two across */
export const PIECES: { work: Work; src: string }[] = [
  { work: "tv", src: wallLook("tv", "walnut") },
  { work: "entree", src: wallLook("entree", "walnut") },
  { work: "mur", src: styleLook("slats") },
  ...(["lit", "dressing", "biblio", "cuisine", "vasque", "bureau", "commode", "niche", "separation"] as const).map((work) => ({ work, src: `/ambiance/piece-${work}.webp` })),
];
/** a piece to choose, in a picture */
export const workLook = (work: Work) => PIECES.find((p) => p.work === work)?.src ?? styleLook("slats");
/** one room bare, then dressed: the same picture but for the wood */
export const PAIRS = {
  salon: { name: { fr: "Salon", en: "Living room" }, before: "/ambiance/salon-avant.webp", after: styleLook("smooth"), alt: { fr: ["salon au mur nu", "le même salon, mur habillé de noyer"], en: ["living room with a bare wall", "the same living room, its wall clad in walnut"] } },
  chambre: { name: { fr: "Chambre", en: "Bedroom" }, before: "/ambiance/chambre-avant.webp", after: "/ambiance/chambre-apres.webp", alt: { fr: ["chambre au mur nu", "la même chambre, tête de lit en tasseaux et chevets suspendus"], en: ["bedroom with a bare wall", "the same bedroom, slatted headboard and floating bedside units"] } },
  bureau: { name: { fr: "Bureau", en: "Office" }, before: "/ambiance/bureau-avant.webp", after: "/ambiance/bureau-apres.webp", alt: { fr: ["coin bureau avec une petite table blanche", "le même coin, bureau sur mesure et mur en tasseaux"], en: ["office corner with a small white table", "the same corner, fitted desk and slatted wall"] } },
  tv: { name: { fr: "Mur TV", en: "TV wall" }, before: "/ambiance/tv-avant.webp", after: "/ambiance/tv-apres.webp", alt: { fr: ["télévision posée sur un petit meuble blanc", "le même mur en tasseaux, télévision accrochée et meuble bas suspendu"], en: ["television on a small white cabinet", "the same wall in slats, the television hung over a floating low unit"] } },
  entree: { name: { fr: "Entrée", en: "Entrance" }, before: "/ambiance/entree-avant.webp", after: "/ambiance/entree-apres.webp", alt: { fr: ["entrée au mur nu, patère et étagère à chaussures", "la même entrée, mur en tasseaux, miroir rond et console suspendue"], en: ["entrance with a bare wall, coat hooks and a shoe rack", "the same entrance, slatted wall, round mirror and floating console"] } },
  dressing: { name: { fr: "Dressing", en: "Wardrobe" }, before: "/ambiance/dressing-avant.webp", after: "/ambiance/dressing-apres.webp", alt: { fr: ["vêtements sur un portant devant un mur nu", "le même mur, dressing en noyer du sol au plafond"], en: ["clothes on a rail in front of a bare wall", "the same wall, a walnut wardrobe from floor to ceiling"] } },
  bain: { name: { fr: "Salle de bain", en: "Bathroom" }, before: "/ambiance/bain-avant.webp", after: "/ambiance/bain-apres.webp", alt: { fr: ["salle de bain avec un lavabo sur colonne", "la même salle de bain, meuble suspendu cannelé et miroir rond"], en: ["bathroom with a pedestal washbasin", "the same bathroom, fluted floating unit and round mirror"] } },
  commerce: { name: { fr: "Commerce", en: "Shop" }, before: "/ambiance/commerce-avant.webp", after: "/ambiance/commerce-apres.webp", alt: { fr: ["petit café au comptoir blanc et mur nu", "le même café, comptoir et mur en tasseaux de noyer"], en: ["small café with a white counter and a bare wall", "the same café, counter and wall in walnut slats"] } },
} as const satisfies Record<string, { name: Record<Locale, string>; before: string; after: string; alt: Record<Locale, readonly [string, string]> }>;
export type PairId = keyof typeof PAIRS;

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
  ...panels.map(styleLook),
  ...PIECES.map((p) => p.src),
  ...Object.values(PAIRS).flatMap((p) => [p.before, p.after]),
  "/ambiance/studio-drone.webp", "/ambiance/studio-drone-tall.webp", // components/home/Studio3D.tsx: a real capture
  ...WOOD_LOOKS.map((l) => l.src),
];

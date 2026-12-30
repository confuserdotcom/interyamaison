
/**
 * What the visitor can ask for in wood (CON-451): the piece, the room, the style, the material and its
 * finish, the storage, the way it opens, the light. Lists and words only: what goes with what is in
 * rules.ts, the drawing in layout.ts, the message in text.ts. The owner hides any of them in the admin
 * (lib/shop/options.ts), so an id is never renamed.
 */
export const works = ["entree", "mur", "tv", "lit", "niche", "biblio", "bureau", "commode", "dressing", "vasque", "cuisine", "separation"] as const;
export const rooms = ["salon", "entree", "chambre", "bureau", "enfant", "bain", "cuisine"] as const;
export const panels = ["slats", "flute", "geo", "frames", "smooth", "clad", "dado", "screen", "textile"] as const;
export const materials = ["veneer", "solid", "melamine", "laminate", "lacquer", "fabric"] as const;
export const cores = ["standard", "hydro"] as const;
export const storages = ["niches", "shelves", "doors", "slides", "glass", "mirrored", "drawers", "rail", "soft"] as const;
export const openings = ["groove", "push", "handle", "grip"] as const;
/** where a strip can go. New ones are added at the end: a saved design lists them in this order */
export const lights = ["top", "niches", "under", "around", "edge", "slats", "tv", "floor"] as const;
/** the strips a new piece opens with; the others are one tap away */
export const START_LIGHTS: readonly (typeof lights)[number][] = ["top", "niches", "under", "around", "edge", "tv"];
export const mirrorShapes = ["round", "arch", "capsule", "organic", "halfmoon", "rect", "drop", "cloud", "none"] as const;
export const families = ["walnuts", "oaks", "greys", "lights", "deeps", "marbles", "fabrics"] as const;

export type Work = (typeof works)[number];
export type Room = (typeof rooms)[number];
export type Panel = (typeof panels)[number];
export type Material = (typeof materials)[number];
export type Core = (typeof cores)[number];
export type Storage = (typeof storages)[number];
export type Opening = (typeof openings)[number];
export type Light = (typeof lights)[number];
export type MirrorShape = (typeof mirrorShapes)[number];
export type Family = (typeof families)[number];

/**
 * The finishes, by generic name: a stand-in for the atelier's sample list until the owner sends it.
 * `tex`: a picture in public/finitions (and its "-s" thumbnail); without one the finish is a plain colour.
 */
/** the finishes: family, French name, English name, colour, and whether it has a picture */
export const F = {
  walnut: ["walnuts", "Noyer naturel", "Natural walnut", "#7b5a45", 1],
  "walnut-dark": ["walnuts", "Noyer foncé", "Dark walnut", "#41291f", 1],
  "walnut-light": ["walnuts", "Noyer miel", "Honey walnut", "#b9804f", 1],
  oak: ["oaks", "Chêne naturel", "Natural oak", "#c6a274", 1],
  "oak-honey": ["oaks", "Chêne doré", "Golden oak", "#c08f4f", 1],
  "oak-smoked": ["oaks", "Chêne fumé", "Smoked oak", "#4a3f36", 1],
  "oak-pale": ["oaks", "Chêne blanchi", "Bleached oak", "#dccdbd", 1],
  "oak-grey": ["greys", "Chêne gris", "Grey oak", "#aaa29a", 1],
  "ash-grey": ["greys", "Frêne gris clair", "Light grey ash", "#b8aca0", 1],
  driftwood: ["greys", "Bois flotté", "Driftwood", "#807265", 1],
  white: ["lights", "Blanc", "White", "#f1eee8", 0],
  cream: ["lights", "Crème", "Cream", "#eadfca", 0],
  cashmere: ["lights", "Cachemire", "Cashmere", "#d3c5b4", 0],
  sand: ["lights", "Sable", "Sand", "#c9b497", 0],
  pearl: ["lights", "Gris perle", "Pearl grey", "#cfccc6", 0],
  black: ["deeps", "Noir mat", "Matt black", "#2b2826", 0],
  anthracite: ["deeps", "Anthracite", "Anthracite", "#45474a", 0],
  sage: ["deeps", "Vert sauge", "Sage green", "#7d8a74", 0],
  midnight: ["deeps", "Bleu nuit", "Midnight blue", "#27384d", 0],
  terracotta: ["deeps", "Terre cuite", "Terracotta", "#a95d40", 0],
  calacatta: ["marbles", "Marbre blanc veiné", "White veined marble", "#e9e7e3", 1],
  "marble-grey": ["marbles", "Marbre gris", "Grey marble", "#c4c5c2", 1],
  "marble-black": ["marbles", "Marbre noir", "Black marble", "#232325", 1],
  linen: ["fabrics", "Lin naturel", "Natural linen", "#c3b29d", 1],
  boucle: ["fabrics", "Bouclette crème", "Cream bouclé", "#ddd0bb", 1],
  velvet: ["fabrics", "Velours olive", "Olive velvet", "#4b4a1c", 1],
  leather: ["fabrics", "Simili cuir cognac", "Cognac faux leather", "#96512b", 1],
  cane: ["fabrics", "Cannage", "Woven cane", "#c7a26c", 1],
} as const satisfies Record<string, readonly [Family, string, string, string, 0 | 1]>;
export type Wood = keyof typeof F;
/** every finish; called "wood" since the first four were */
export const woods = Object.keys(F) as Wood[];
export const familyOf = (id: Wood): Family => F[id][0];
export const finishColour = (id: Wood): string => F[id][3];
/** the finish as a CSS background; `small` for a button */
export const finishPaint = (id: Wood, small = false): string => (F[id][4] ? `${F[id][3]} url("/finitions/${id}${small ? "-s" : ""}.webp")` : F[id][3]);
/** finishes light enough to need dark marks on them */
export const isPale = (id: Wood) => { const n = parseInt(F[id][3].slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 150; };

/** the families of finishes each material comes in */
export const FAMILIES: Record<Material, readonly Family[]> = {
  veneer: ["walnuts", "oaks", "greys"],
  solid: ["walnuts", "oaks"],
  melamine: ["walnuts", "oaks", "greys", "lights", "deeps", "marbles"],
  laminate: ["walnuts", "oaks", "greys", "lights", "deeps", "marbles"],
  lacquer: ["lights", "deeps"],
  fabric: ["fabrics"],
};

type Range = { min: number; max: number; start: number };
type Info = {
  rooms: readonly Room[]; width: Range; height: Range;
  /** what may be asked in it, and what it opens with; "soft" follows doors and drawers */
  storage: readonly Storage[]; start: readonly Storage[];
  /** the style it opens in, until the visitor picks one */
  panel: Panel;
  /** a wall that is dressed (true), or a piece of furniture whose fronts wear the style */
  wall: boolean;
  /** the piece of furniture that may hang on a dressed wall */
  unit: boolean;
};
const r = (min: number, max: number, start: number): Range => ({ min, max, start });
const doors = ["doors", "slides", "glass", "mirrored"] as const;
export const WORKS: Record<Work, Info> = {
  entree: { panel: "slats", rooms: ["entree", "salon"], width: r(100, 300, 200), height: r(200, 280, 240), storage: ["niches", "shelves", "doors", "drawers", "soft"], start: ["drawers"], wall: true, unit: true },
  mur: { panel: "slats", rooms: ["salon", "entree", "chambre", "bureau", "enfant", "bain", "cuisine"], width: r(80, 600, 300), height: r(100, 300, 250), storage: ["niches", "shelves"], start: [], wall: true, unit: false },
  tv: { panel: "slats", rooms: ["salon", "chambre"], width: r(90, 450, 160), height: r(200, 300, 250), storage: ["niches", "shelves", "doors", "slides", "glass", "drawers", "soft"], start: ["drawers"], wall: true, unit: true },
  lit: { panel: "slats", rooms: ["chambre", "enfant"], width: r(120, 420, 300), height: r(90, 280, 130), storage: ["niches", "shelves", "drawers", "soft"], start: ["drawers"], wall: true, unit: true },
  niche: { panel: "slats", rooms: ["salon", "entree", "chambre", "bureau", "bain"], width: r(60, 300, 140), height: r(100, 280, 230), storage: ["niches", "shelves"], start: ["shelves"], wall: true, unit: false },
  biblio: { panel: "smooth", rooms: ["salon", "bureau", "chambre", "enfant", "entree"], width: r(80, 450, 240), height: r(120, 280, 240), storage: ["niches", "shelves", "doors", "slides", "glass", "drawers", "soft"], start: ["shelves", "drawers"], wall: false, unit: false },
  bureau: { panel: "smooth", rooms: ["bureau", "chambre", "enfant", "salon"], width: r(90, 300, 160), height: r(72, 260, 75), storage: ["niches", "shelves", "doors", "drawers", "soft"], start: ["drawers"], wall: false, unit: false },
  commode: { panel: "flute", rooms: ["chambre", "entree", "salon", "enfant"], width: r(60, 220, 140), height: r(60, 130, 85), storage: ["niches", "doors", "glass", "drawers", "soft"], start: ["drawers"], wall: false, unit: false },
  dressing: { panel: "smooth", rooms: ["chambre", "entree", "enfant"], width: r(80, 500, 260), height: r(180, 300, 250), storage: ["niches", "shelves", ...doors, "drawers", "rail", "soft"], start: ["shelves", "drawers", "rail"], wall: false, unit: false },
  vasque: { panel: "flute", rooms: ["bain"], width: r(50, 240, 120), height: r(35, 90, 50), storage: ["niches", "shelves", "doors", "drawers", "soft"], start: ["drawers"], wall: false, unit: false },
  separation: { panel: "slats", rooms: ["entree", "salon", "bureau", "cuisine"], width: r(60, 300, 120), height: r(200, 300, 250), storage: ["niches", "shelves"], start: ["niches"], wall: false, unit: false },
  cuisine: { panel: "smooth", rooms: ["cuisine", "salon"], width: r(150, 600, 340), height: r(200, 280, 240), storage: ["niches", "shelves", "doors", "slides", "glass", "drawers", "soft"], start: ["shelves", "drawers"], wall: false, unit: false },
};
/** step of the size sliders, in cm */
export const STEP = 5;
/** a sliding door needs this much width, in cm */
export const SLIDE_MIN = 140;

/** a niche or a drawer the visitor put on the wall: cm from its left edge and from the floor */
export type Item = { kind: "niche" | "drawer"; x: number; y: number; w: number; h: number; led: boolean; glass: boolean };

export type Wall = {
  work: Work; room: Room; panel: Panel; material: Material; wood: Wood; core: Core;
  storage: readonly Storage[]; opening: Opening; light: readonly Light[];
  mirror: MirrorShape; unit: boolean; width: number; height: number;
  /** the television's diagonal, in inches; null: none given (an older link) */
  tv: number | null;
  /** the niches and drawers where the visitor put them; null: where the atelier would */
  items: readonly Item[] | null;
  /** the size the visitor last arranged those pieces at: they follow the wall from there, so a size tried and left changes nothing. Never in a link */
  from?: { width: number; height: number; tv: number | null; items: readonly Item[] };
};
export const START: Wall = {
  work: "entree", room: "entree", panel: "slats", material: "veneer", wood: "walnut", core: "standard",
  storage: WORKS.entree.start, opening: "groove", light: ["top", "under", "around", "edge"], mirror: "round", unit: true, tv: null, items: null,
  width: WORKS.entree.width.start, height: WORKS.entree.height.start,
};

/** the television sizes offered as buttons, in inches; any size from TV_RANGE can be typed */
export const TV_SIZES = [32, 43, 50, 55, 65, 75, 85] as const;
export const TV_RANGE = [24, 100] as const;
export const TV_START = 55;
/** a 16:9 screen in cm, from its diagonal in inches */
export const tvBox = (inches: number) => ({ w: (inches * 2.54 * 16) / Math.hypot(16, 9), h: (inches * 2.54 * 9) / Math.hypot(16, 9) });
/** cm of wood left on each side of the screen: 15 to 20 (the owner's rule, 2026-12-30) */
export const TV_SIDE = 15;
/** the panel for a television: the first width that leaves at least TV_SIDE on each side. With STEP that is never more than 20 */
export const panelForTv = (inches: number) => Math.max(WORKS.tv.width.min, Math.ceil((tvBox(inches).w + 2 * TV_SIDE + STEP) / STEP) * STEP);
/** the narrowest panel that still holds it */
export const tvMin = (inches: number) => Math.max(WORKS.tv.width.min, Math.ceil((tvBox(inches).w + 2 * TV_SIDE) / STEP) * STEP);

/** the piece's mirror in cm, as both drawings show it; `s`: its shape in the 3D studio */
export const MIRROR_CM: Record<Exclude<MirrorShape, "none">, { w: number; h: number; s: string }> = {
  round: { w: 90, h: 90, s: "round" }, arch: { w: 75, h: 130, s: "arch" }, capsule: { w: 60, h: 130, s: "capsule" }, organic: { w: 90, h: 110, s: "organic" },
  halfmoon: { w: 60, h: 120, s: "halfmoon" }, rect: { w: 100, h: 70, s: "rect" }, drop: { w: 65, h: 100, s: "drop" }, cloud: { w: 110, h: 75, s: "cloud" },
};

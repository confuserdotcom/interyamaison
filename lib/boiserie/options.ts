import type { Locale } from "@/lib/site";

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
export const lights = ["top", "niches", "under", "around"] as const;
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
const F = {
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
  entree: { panel: "slats", rooms: ["entree", "salon"], width: r(100, 300, 200), height: r(200, 280, 240), storage: ["niches", "shelves", "doors", "drawers", "soft"], start: ["drawers", "soft"], wall: true, unit: true },
  mur: { panel: "slats", rooms: ["salon", "entree", "chambre", "bureau", "enfant", "bain", "cuisine"], width: r(80, 600, 300), height: r(100, 300, 250), storage: ["niches", "shelves"], start: [], wall: true, unit: false },
  tv: { panel: "slats", rooms: ["salon", "chambre"], width: r(160, 450, 320), height: r(200, 300, 250), storage: ["niches", "shelves", "doors", "slides", "glass", "drawers", "soft"], start: ["drawers", "soft"], wall: true, unit: true },
  lit: { panel: "slats", rooms: ["chambre", "enfant"], width: r(120, 420, 300), height: r(90, 280, 130), storage: ["niches", "shelves", "drawers", "soft"], start: ["drawers", "soft"], wall: true, unit: true },
  niche: { panel: "slats", rooms: ["salon", "entree", "chambre", "bureau", "bain"], width: r(60, 300, 140), height: r(100, 280, 230), storage: ["niches", "shelves"], start: ["shelves"], wall: true, unit: false },
  biblio: { panel: "smooth", rooms: ["salon", "bureau", "chambre", "enfant", "entree"], width: r(80, 450, 240), height: r(120, 280, 240), storage: ["niches", "shelves", "doors", "slides", "glass", "drawers", "soft"], start: ["shelves", "doors", "soft"], wall: false, unit: false },
  bureau: { panel: "smooth", rooms: ["bureau", "chambre", "enfant", "salon"], width: r(90, 300, 160), height: r(72, 260, 75), storage: ["niches", "shelves", "doors", "drawers", "soft"], start: ["drawers", "soft"], wall: false, unit: false },
  commode: { panel: "flute", rooms: ["chambre", "entree", "salon", "enfant"], width: r(60, 220, 140), height: r(60, 130, 85), storage: ["niches", "doors", "glass", "drawers", "soft"], start: ["drawers", "soft"], wall: false, unit: false },
  dressing: { panel: "smooth", rooms: ["chambre", "entree", "enfant"], width: r(80, 500, 260), height: r(180, 300, 250), storage: ["niches", "shelves", ...doors, "drawers", "rail", "soft"], start: ["doors", "drawers", "rail", "soft"], wall: false, unit: false },
  vasque: { panel: "flute", rooms: ["bain"], width: r(50, 240, 120), height: r(35, 90, 50), storage: ["niches", "shelves", "doors", "drawers", "soft"], start: ["drawers", "soft"], wall: false, unit: false },
  separation: { panel: "slats", rooms: ["entree", "salon", "bureau", "cuisine"], width: r(60, 300, 120), height: r(200, 300, 250), storage: ["niches", "shelves"], start: ["niches"], wall: false, unit: false },
  cuisine: { panel: "smooth", rooms: ["cuisine", "salon"], width: r(150, 600, 340), height: r(200, 280, 240), storage: ["niches", "shelves", "doors", "slides", "glass", "drawers", "soft"], start: ["doors", "drawers", "soft"], wall: false, unit: false },
};
/** step of the size sliders, in cm */
export const STEP = 5;
/** a sliding door needs this much width, in cm */
export const SLIDE_MIN = 140;

export type Wall = {
  work: Work; room: Room; panel: Panel; material: Material; wood: Wood; core: Core;
  storage: readonly Storage[]; opening: Opening; light: readonly Light[];
  mirror: MirrorShape; unit: boolean; width: number; height: number;
};
export const START: Wall = {
  work: "entree", room: "entree", panel: "slats", material: "veneer", wood: "walnut", core: "standard",
  storage: WORKS.entree.start, opening: "groove", light: ["top", "under", "around"], mirror: "round", unit: true,
  width: WORKS.entree.width.start, height: WORKS.entree.height.start,
};

const names = <K extends string>(o: Record<K, readonly [string, string]>, i: 0 | 1) => Object.fromEntries(Object.entries<readonly [string, string]>(o).map(([k, v]) => [k, v[i]])) as Record<K, string>;
const W = {
  works: { entree: ["Entrée", "Entrance"], mur: ["Habillage mural", "Wall cladding"], tv: ["Meuble TV", "TV wall"], lit: ["Tête de lit", "Headboard"], niche: ["Niche", "Niche"], biblio: ["Bibliothèque", "Bookcase"], bureau: ["Bureau", "Desk"], commode: ["Commode", "Chest of drawers"], dressing: ["Dressing, placard", "Wardrobe"], vasque: ["Meuble de salle de bain", "Bathroom unit"], cuisine: ["Cuisine", "Kitchen"], separation: ["Séparation", "Room divider"] },
  rooms: { salon: ["Salon", "Living room"], entree: ["Entrée, couloir", "Hallway"], chambre: ["Chambre", "Bedroom"], bureau: ["Bureau", "Office"], enfant: ["Chambre d’enfant", "Child’s room"], bain: ["Salle de bain", "Bathroom"], cuisine: ["Cuisine", "Kitchen"] },
  panels: { slats: ["Tasseaux", "Slats"], flute: ["Cannelé", "Fluted"], geo: ["Panneaux géométriques", "Geometric panels"], frames: ["Moulures", "Mouldings"], smooth: ["Aplat lisse", "Smooth"], clad: ["Bardage", "Boarding"], dado: ["Soubassement", "Half-height panels"], screen: ["Claustra", "Cut screen"], textile: ["Plaquage textile", "Upholstered"] },
  materials: { veneer: ["Placage bois naturel", "Natural wood veneer"], solid: ["Bois massif", "Solid wood"], melamine: ["MDF mélaminé", "Melamine MDF"], laminate: ["Stratifié décor", "Decor laminate"], lacquer: ["MDF laqué", "Lacquered MDF"], fabric: ["Tissu", "Fabric"] },
  cores: { standard: ["MDF standard", "Standard MDF"], hydro: ["MDF hydrofuge", "Moisture-resistant MDF"] },
  storage: { niches: ["Niches ouvertes", "Open niches"], shelves: ["Étagères", "Shelves"], doors: ["Portes battantes", "Hinged doors"], slides: ["Portes coulissantes", "Sliding doors"], glass: ["Portes vitrées", "Glass doors"], mirrored: ["Portes miroir", "Mirror doors"], drawers: ["Tiroirs", "Drawers"], rail: ["Penderie", "Hanging rail"], soft: ["Fermeture amortie", "Soft close"] },
  openings: { groove: ["Sans poignée, à gorge", "Handleless groove"], push: ["Push", "Push to open"], handle: ["Poignée en applique", "Surface handle"], grip: ["Prise de main", "Cut-out grip"] },
  lights: { top: ["En haut", "Along the top"], niches: ["Dans les niches", "In the niches"], under: ["Sous le meuble", "Under the unit"], around: ["Autour du miroir", "Around the mirror"] },
  mirrors: { round: ["Rond", "Round"], arch: ["Arche", "Arch"], capsule: ["Capsule", "Capsule"], organic: ["Organique", "Organic"], halfmoon: ["Demi-lune", "Half-moon"], rect: ["Rectangle", "Rectangle"], drop: ["Goutte", "Drop"], cloud: ["Nuage", "Cloud"], none: ["Sans miroir", "No mirror"] },
  families: { walnuts: ["Noyers", "Walnuts"], oaks: ["Chênes", "Oaks"], greys: ["Bois grisés", "Greyed woods"], lights: ["Unis clairs", "Light plains"], deeps: ["Unis soutenus", "Deep plains"], marbles: ["Marbres", "Marbles"], fabrics: ["Tissus", "Fabrics"] },
} as const;
const unit = { entree: ["Console suspendue", "Floating console"], tv: ["Meuble bas suspendu", "Floating low unit"], lit: ["Chevets suspendus", "Floating bedside units"] } as const;

const build = (i: 0 | 1) => ({
  works: names(W.works, i), rooms: names(W.rooms, i), panels: names(W.panels, i), materials: names(W.materials, i), cores: names(W.cores, i),
  storage: names(W.storage, i), openings: names(W.openings, i), lights: names(W.lights, i), mirrors: names(W.mirrors, i), families: names(W.families, i),
  woods: Object.fromEntries(woods.map((id) => [id, F[id][1 + i]])) as Record<Wood, string>,
  unit: names(unit, i) as Partial<Record<Work, string>>,
});
const words = { fr: build(0), en: build(1) };
export const wallWords = (lang: Locale) => words[lang];

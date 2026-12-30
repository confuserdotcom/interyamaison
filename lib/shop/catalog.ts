import type { Photo } from "@/lib/photos";
import type { RoomSlug } from "@/lib/roomPages";
import { RGB, colorLabel, neonHex, parseNeonColor } from "@/lib/neon/spectrum";

/**
 * The catalogue: what the atelier sells, in six families.
 * The products below are TEST DATA (names, prices, sizes) until the owner
 * fills the real catalogue from the admin; the database then replaces them.
 */
export const categoryIds = ["miroirs", "neons", "bois", "papier-peint", "tableaux", "sur-mesure"] as const;
export type CategoryId = (typeof categoryIds)[number];

/** the 3D studio can show and price these */
export const configTypes = ["mirror", "neon", "art", "wood", "wallpaper"] as const;
export type ConfigType = (typeof configTypes)[number];

export type T = { fr: string; en: string };
/** where a picture comes from: a photograph of the piece, a stand-in of a similar piece, an AI picture, a 3D render, or an ambiance picture: the real piece imagined in a room (CON-453) */
export type ImgSource = "photo" | "standin" | "ai" | "render" | "ambiance";
/**
 * One product picture (ADR 0013). shot: which picture of the shot system (lib/ai/shotPlan.ts) it is.
 * shows: every option group that changes how it looks, with the value it shows ({ size, finish, led... });
 * none means no option is visible. finish: the older single-finish form, read as shows { finish }.
 * sha256 and bytes: of the stored file, so a check can tell when it changed. bg: the picture's average
 * colour (#rrggbb), painted under it while it loads so a swap never flashes white. Rules: lib/shop/images.ts.
 */
export type Img = {
  src: string; w: number; h: number; alt: T; shot?: string; finish?: string;
  shows?: Record<string, string>; source?: ImgSource; sha256?: string; bytes?: number; bg?: string;
};
/** a picture waiting for approval: its file is in Storage, these are its details. from: the pipeline and version that made it */
export type ProposedImg = {
  src: string; shot: string; shows: Record<string, string>; source: ImgSource; sha256: string; bytes: number; w: number; h: number; bg?: string; from?: string; at?: string;
};

export type Category = { id: CategoryId; name: T; line: T; config: ConfigType | null; cover: Img };

export type Variant = { id: string; label: T; price: number; dims: T };
export type Finish = { id: string; label: T; swatch: string; delta?: number };
/**
 * One value of an option group (CON-156). `delta` is its supplement in dirhams, added
 * by priceFor only. `studio` is what goes into the studio link when the group names a
 * `studio` parameter: the value's id by default, nothing when null.
 */
export type OptionValue = { id: string; label: T; swatch?: string; delta?: number; studio?: string | null };
/**
 * A choice made on top of size and finish: LED tone, anti-fog, fixing... The first value
 * is chosen when the page opens. A group or a value is data only: the buy box, the price,
 * the cart, the order and the admin all read this list (docs/catalogue/ADDING.md).
 */
/**
 * A group of options. `looks`: whether the choice changes how the piece looks in a picture
 * (true when left out). An anti-fog film does not show, so it is false there, and the list of
 * pictures a product needs (lib/shop/coverage.ts) is not multiplied by it. Size and finish always count.
 */
export type OptionGroup = { id: string; label: T; values: OptionValue[]; studio?: string; looks?: boolean };
/**
 * Which options go together (ADR 0014): when every value in `if` is chosen, none of the
 * values in `not` may be. Keys are option group ids, plus `size` and `finish`. `why` is
 * shown to the client. Checked and applied in lib/shop/rules.ts; never changes a price.
 */
export type OptionRule = { if: Record<string, string>; not: Record<string, string[]>; why: T };

export type Product = {
  slug: string;
  category: CategoryId;
  name: string;
  kind: T;
  collection?: T;
  variants: Variant[];
  finishes?: Finish[];
  /** further choices, each priced by its values' delta (lib/shop/choices.ts) */
  options?: OptionGroup[];
  /** options that do not go together (ADR 0014); none means any combination is sold */
  rules?: OptionRule[];
  images: Img[];
  /** pictures imported from a render batch, waiting for a person to approve them in the contact sheet (ADR 0013); never shown on the site */
  proposed?: ProposedImg[];
  description: T;
  materials: T[];
  /** working days from confirmed order to delivery */
  leadDays: [number, number];
  /** made after the order (true) or on the showroom shelf (false) */
  madeToOrder: boolean;
  /** the studio type and a preset query to open this piece in 3D */
  config?: { type: ConfigType; query: string };
  rooms: RoomSlug[];
  featured?: boolean;
  fragile?: boolean;
  active?: boolean;
};

export const img = (p: Photo): Img => ({ src: p.src, w: p.w, h: p.h, alt: p.alt });

/** a picture of the 2026 catalogue (lib/shop/fresh.ts), 4:5 */
const piece = (name: string, w: number, fr: string, en: string): Img => ({ src: `/catalog/pieces/${name}.jpg`, w, h: (w / 4) * 5, alt: { fr, en } });

export const CATEGORIES: Category[] = [
  { id: "miroirs", name: { fr: "Miroirs", en: "Mirrors" }, line: { fr: "Coupés, encadrés et posés à Oujda", en: "Cut, framed and hung in Oujda" }, config: "mirror", cover: piece("miroir-organique-laiton-brass", 1120, "Miroir galet au fin cadre laiton au-dessus d’une console", "Pebble mirror with a thin brass frame above a console") },
  { id: "bois", name: { fr: "Boiserie", en: "Woodwork" }, line: { fr: "Entrées, murs TV, tasseaux et claustras", en: "Entrances, TV walls, slats and screens" }, config: "wood", cover: piece("tasseaux-chene-oak", 1120, "Mur en tasseaux de chêne derrière un canapé en lin", "Oak slat wall behind a linen sofa") },
  { id: "neons", name: { fr: "Néons LED", en: "LED neon" }, line: { fr: "Votre mot, votre logo, en lumière", en: "Your word, your logo, in light" }, config: "neon", cover: piece("neon-salam-pink", 1120, "Néon rose « salam » au-dessus d’un canapé, le soir", "Pink “salam” neon above a sofa, in the evening") },
  { id: "papier-peint", name: { fr: "Papier peint", en: "Wallpaper" }, line: { fr: "Motifs, panoramiques et impressions sur mesure", en: "Patterns, murals and custom prints" }, config: "wallpaper", cover: piece("papier-peint-arches-terracotta", 1120, "Papier peint à arches terre cuite dans une chambre", "Terracotta arch wallpaper in a bedroom") },
  { id: "tableaux", name: { fr: "Tableaux", en: "Art" }, line: { fr: "Peints, en relief ou imprimés d’après votre image", en: "Painted, textured or printed from your image" }, config: "art", cover: piece("tableau-pivoine", 1120, "La pivoine blanche et or accrochée au-dessus d’un salon marocain", "The white and gold peony hung above a Moroccan sofa") },
  { id: "sur-mesure", name: { fr: "Sur mesure", en: "Made to measure" }, line: { fr: "Votre dessin, votre photo, notre atelier", en: "Your drawing, your photo, our atelier" }, config: null, cover: piece("coin-priere-cnc-oak", 1120, "Organiseur de coin prière en bois ajouré, dans un salon", "Prayer-corner organiser in pierced wood, in a living room") },
];

/** families kept out of the public site (the owner, 2026-12-30). The admin and the orders already placed still know them: empty this list to show them again */
export const HIDDEN_CATEGORIES: readonly CategoryId[] = ["papier-peint"];
export const isShown = (id: CategoryId) => !HIDDEN_CATEGORIES.includes(id);
/** the families a visitor sees */
export const SHOWN_CATEGORIES = CATEGORIES.filter((c) => isShown(c.id));

/**
 * A product's finish by id. A neon sign can be any tube or any colour, not only
 * the presets it lists: those are priced like a plain tube (the colour-changing
 * tube keeps its supplement), and named after the tube or the hex.
 */
export function finishOf(p: Pick<Product, "finishes" | "config">, id: string | undefined): Finish | undefined {
  if (!id) return undefined;
  const own = p.finishes?.find((f) => f.id === id);
  if (own || p.config?.type !== "neon") return own;
  const c = parseNeonColor(id);
  if (!c) return undefined;
  const listed = p.finishes?.find((f) => f.id === c);
  if (listed) return listed;
  return { id: c, label: { fr: colorLabel(c, "fr"), en: colorLabel(c, "en") }, swatch: c === "rgb" ? RGB.swatch : neonHex(c), delta: c === "rgb" ? NEON_RGB_DELTA : 0 };
}

/** what the colour-changing tube adds to a neon sign */
export const NEON_RGB_DELTA = 250;

export const category = (id: string) => CATEGORIES.find((c) => c.id === id) ?? null;

export const productUrl = (lang: string, slug: string) => `/${lang}/produit/${slug}`;
export const minPrice = (p: Product) => Math.min(...p.variants.map((x) => x.price));
/**
 * A piece with no price yet, every size at 0 DH: it is made for one wall, so the atelier quotes it (CON-457).
 * It shows "on quote", asks for a phone number instead of filling the cart, and the checkout refuses it.
 * The day the owner types a price in the admin, it sells like any other.
 */
export const onQuote = (p: Pick<Product, "variants">) => p.variants.every((x) => !x.price);

/** room names as a shopper says them (the room pages' titles are about mirrors) */
export const ROOM_LABELS: Record<RoomSlug, T> = {
  "salle-de-bain": { fr: "Salle de bain", en: "Bathroom" },
  entree: { fr: "Entrée", en: "Hallway" },
  salon: { fr: "Salon", en: "Living room" },
  chambre: { fr: "Chambre", en: "Bedroom" },
  bureau: { fr: "Bureau", en: "Office" },
  "salon-de-coiffure": { fr: "Salon de coiffure", en: "Hair salon" },
  commerces: { fr: "Café, boutique, hôtel", en: "Café, shop, hotel" },
};

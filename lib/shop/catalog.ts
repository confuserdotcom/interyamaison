import { PHOTOS, type Photo } from "@/lib/photos";
import { TEST_RENDERS } from "./testRenders";
import type { RoomSlug } from "@/lib/roomPages";
import { RGB, colorLabel, neonHex, parseNeonColor, tube } from "@/lib/neon/spectrum";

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
/** where a picture comes from: a photograph of the piece, a stand-in of a similar piece, an AI picture, a 3D render */
export type ImgSource = "photo" | "standin" | "ai" | "render";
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

const img = (p: Photo): Img => ({ src: p.src, w: p.w, h: p.h, alt: p.alt });
/**
 * A test product's pictures: its test renders when a batch was imported for it (lib/shop/testRenders.ts,
 * written by scripts/catalogue/fixtures.mjs), else the stock stand-ins given here. Test data only:
 * the database's products carry their own pictures.
 */
const pictures = (slug: string, stock: Img[]): Img[] => TEST_RENDERS[slug]?.length ? TEST_RENDERS[slug] : stock;
// Licensed stand-in photographs (see docs/shop-setup.md); the owner's own photos replace them in Admin.
const stand = (name: string, w: number, h: number, fr: string, en: string): Img => ({ src: `/catalog/${name}.jpg`, w, h, alt: { fr, en } });

export const CATEGORIES: Category[] = [
  { id: "miroirs", name: { fr: "Miroirs", en: "Mirrors" }, line: { fr: "Coupés, encadrés et posés à Oujda", en: "Cut, framed and hung in Oujda" }, config: "mirror", cover: img(PHOTOS.organicBrass) },
  { id: "neons", name: { fr: "Néons LED", en: "LED neon" }, line: { fr: "Votre mot, votre logo, en lumière", en: "Your word, your logo, in light" }, config: "neon", cover: stand("neon-standin-1", 1200, 823, "Néon rose en écriture manuscrite sur un mur de briques blanches", "Pink script neon on a white brick wall") },
  { id: "bois", name: { fr: "Bois mural", en: "Wood walls" }, line: { fr: "Tasseaux, claustras et panneaux découpés", en: "Slats, screens and cut panels" }, config: "wood", cover: stand("bois-standin-1", 928, 1152, "Mur en tasseaux de chêne derrière un canapé", "Oak slat wall behind a sofa") },
  { id: "papier-peint", name: { fr: "Papier peint", en: "Wallpaper" }, line: { fr: "Motifs, panoramiques et impressions sur mesure", en: "Patterns, murals and custom prints" }, config: "wallpaper", cover: stand("pp-standin-1", 928, 1152, "Papier peint à arches terre cuite", "Terracotta arch wallpaper") },
  { id: "tableaux", name: { fr: "Tableaux", en: "Art" }, line: { fr: "Peints, en relief ou imprimés d’après votre image", en: "Painted, textured or printed from your image" }, config: "art", cover: img(PHOTOS.artPeony) },
  { id: "sur-mesure", name: { fr: "Sur mesure", en: "Made to measure" }, line: { fr: "Votre dessin, votre photo, notre atelier", en: "Your drawing, your photo, our atelier" }, config: null, cover: img(PHOTOS.prayerCorner) },
];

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

export const category = (id: string) => CATEGORIES.find((c) => c.id === id) ?? null;

const v = (id: string, fr: string, en: string, price: number, dfr: string, den = dfr): Variant => ({ id, label: { fr, en }, price, dims: { fr: dfr, en: den } });
const FR = { brass: "Laiton brossé", oak: "Chêne clair", walnut: "Noyer", black: "Noir mat" };
const frames: Finish[] = [
  { id: "brass", label: { fr: FR.brass, en: "Brushed brass" }, swatch: "#a8865a" },
  { id: "oak", label: { fr: FR.oak, en: "Light oak" }, swatch: "#c9a77c" },
  { id: "walnut", label: { fr: FR.walnut, en: "Walnut" }, swatch: "#7a5238", delta: 150 },
  { id: "black", label: { fr: FR.black, en: "Matt black" }, swatch: "#2b2420" },
];
// the neon presets shown first on a product; any other tube or colour can still be picked (finishOf)
const neonFinish = (id: string, delta?: number): Finish =>
  id === "rgb" ? { id, label: RGB.label, swatch: RGB.swatch, delta } : { id, label: tube(id)!.label, swatch: tube(id)!.hex, delta };
const NEON_RGB_DELTA = 250;
const neonColours: Finish[] = [neonFinish("warm"), neonFinish("pink"), neonFinish("blue"), neonFinish("rgb", NEON_RGB_DELTA)];

export const SEED_PRODUCTS: Product[] = [
  {
    slug: "miroir-organique-laiton", category: "miroirs", name: "Sable", kind: { fr: "Miroir organique", en: "Organic mirror" },
    collection: { fr: "Collection Galets", en: "Pebble collection" },
    variants: [v("60x90", "60 × 90 cm", "60 × 90 cm", 1890, "60 × 90 cm, 9 kg"), v("80x120", "80 × 120 cm", "80 × 120 cm", 2790, "80 × 120 cm, 15 kg"), v("100x160", "100 × 160 cm", "100 × 160 cm", 3990, "100 × 160 cm, 25 kg")],
    finishes: frames,
    images: [img(PHOTOS.organicBrass), img(PHOTOS.wavyStanding), img(PHOTOS.showroom)],
    description: { fr: "Une forme de galet poli, un fin cadre en laiton brossé. Le verre de 5 mm est coupé et biseauté à l’atelier, le cadre est monté à la main.", en: "A polished-pebble outline with a thin brushed-brass frame. The 5 mm glass is cut and bevelled in the atelier, the frame is fitted by hand." },
    materials: [{ fr: "Verre argenté 5 mm, sans plomb", en: "5 mm lead-free silvered glass" }, { fr: "Cadre aluminium finition laiton brossé", en: "Aluminium frame, brushed-brass finish" }, { fr: "Fixation murale invisible incluse", en: "Hidden wall fixing included" }],
    leadDays: [5, 8], madeToOrder: true, config: { type: "mirror", query: "r=hall&s=organic&w=80&h=120&f=brass" }, rooms: ["entree", "chambre", "bureau"], featured: true, fragile: true,
  },
  {
    slug: "miroir-rond-led", category: "miroirs", name: "Lune", kind: { fr: "Miroir rond rétroéclairé", en: "Round backlit mirror" },
    collection: { fr: "Salle de bain", en: "Bathroom" },
    variants: [v("60", "Ø 60 cm", "Ø 60 cm", 1490, "Ø 60 cm, 6 kg"), v("80", "Ø 80 cm", "Ø 80 cm", 2190, "Ø 80 cm, 10 kg"), v("100", "Ø 100 cm", "Ø 100 cm", 2990, "Ø 100 cm, 15 kg")],
    finishes: [{ id: "warm", label: { fr: "LED blanc chaud", en: "Warm white LED" }, swatch: "#ffd49a" }, { id: "neutral", label: { fr: "LED neutre", en: "Neutral LED" }, swatch: "#fff0dc" }],
    // test data (CON-165): anti-fog as an option group, and one example rule to show how rules work.
    // The atelier's real answer replaces both through catalogue/choices.csv and rules.csv.
    options: [{
      id: "antifog", label: { fr: "Anti-buée", en: "Anti-fog" }, studio: "fog", looks: false,
      values: [{ id: "no", label: { fr: "Sans", en: "Without" }, studio: null }, { id: "yes", label: { fr: "Avec anti-buée", en: "With anti-fog" }, delta: 450, studio: "1" }],
    }],
    rules: [{ if: { size: "60" }, not: { antifog: ["yes"] }, why: { fr: "L’anti-buée commence à Ø 80 cm.", en: "Anti-fog starts at Ø 80 cm." } }],
    images: pictures("miroir-rond-led", [img(PHOTOS.bathRound), img(PHOTOS.bathPebble), img(PHOTOS.bathOrganic)]),
    description: { fr: "Un halo de lumière derrière le verre, un interrupteur tactile, une alimentation étanche. Pensé pour la salle de bain.", en: "A halo of light behind the glass, a touch switch and a sealed power supply. Made for bathrooms." },
    materials: [{ fr: "Verre argenté 5 mm", en: "5 mm silvered glass" }, { fr: "Ruban LED IP65, 24 V", en: "IP65 24 V LED strip" }, { fr: "Interrupteur tactile", en: "Touch switch" }],
    leadDays: [5, 8], madeToOrder: true, config: { type: "mirror", query: "r=bath&s=round&w=80&h=80&f=none&l=back" }, rooms: ["salle-de-bain", "salon-de-coiffure"], featured: true, fragile: true,
  },
  {
    slug: "miroir-capsule-led", category: "miroirs", name: "Capsule", kind: { fr: "Miroir capsule LED", en: "LED capsule mirror" },
    variants: [v("50x90", "50 × 90 cm", "50 × 90 cm", 1690, "50 × 90 cm"), v("60x120", "60 × 120 cm", "60 × 120 cm", 2390, "60 × 120 cm")],
    images: [img(PHOTOS.bathCapsule), img(PHOTOS.bathOrganicUnit)],
    description: { fr: "Une capsule allongée qui grandit la pièce, rétroéclairée en blanc chaud.", en: "A tall capsule that makes the room feel bigger, warm-white backlit." },
    materials: [{ fr: "Verre argenté 5 mm", en: "5 mm silvered glass" }, { fr: "LED IP65", en: "IP65 LED" }],
    leadDays: [5, 8], madeToOrder: true, config: { type: "mirror", query: "r=bath&s=capsule&w=60&h=120&f=none&l=back" }, rooms: ["salle-de-bain"], fragile: true,
  },
  {
    slug: "miroir-ondule-sur-pied", category: "miroirs", name: "Vague", kind: { fr: "Miroir ondulé sur pied", en: "Wavy floor mirror" },
    variants: [v("70x170", "70 × 170 cm", "70 × 170 cm", 3290, "70 × 170 cm, 28 kg")],
    finishes: frames,
    images: [img(PHOTOS.wavyStanding), img(PHOTOS.organicBrass)],
    description: { fr: "Un grand miroir aux bords ondulés, posé contre le mur ou fixé.", en: "A tall wavy-edged mirror, leaning on the wall or fixed." },
    materials: [{ fr: "Verre 5 mm", en: "5 mm glass" }, { fr: "Dos en MDF hydrofuge", en: "Moisture-resistant MDF back" }],
    leadDays: [6, 10], madeToOrder: true, config: { type: "mirror", query: "r=bedroom&s=wavy&w=70&h=170&m=floor&f=oak" }, rooms: ["chambre", "entree"], fragile: true,
  },
  {
    slug: "neon-salam", category: "neons", name: "Salam", kind: { fr: "Néon LED", en: "LED neon" },
    variants: [v("60", "60 cm", "60 cm", 1290, "60 × 25 cm"), v("90", "90 cm", "90 cm", 1790, "90 × 38 cm"), v("120", "120 cm", "120 cm", 2390, "120 × 50 cm")],
    finishes: neonColours,
    images: [stand("neon-standin-1", 1200, 823, "Néon rose en écriture manuscrite sur un mur de briques blanches", "Pink script neon on a white brick wall"), stand("neon-standin-2", 1200, 609, "Néon jaune au-dessus d’un mur de fleurs", "Yellow neon above a flower wall")],
    description: { fr: "Un néon LED souple sur plaque acrylique transparente découpée à la forme. Variateur et télécommande inclus, 50 000 heures de lumière.", en: "Flexible LED neon on clear acrylic cut to shape. Dimmer and remote included, 50,000 hours of light." },
    materials: [{ fr: "Néon LED silicone 8 mm", en: "8 mm silicone LED neon" }, { fr: "Plaque acrylique 5 mm", en: "5 mm acrylic backing" }, { fr: "Transformateur 12 V, câble 2 m", en: "12 V adapter, 2 m cable" }],
    leadDays: [4, 7], madeToOrder: true, config: { type: "neon", query: "text=salam&font=script&color=pink&w=90" }, rooms: ["salon", "chambre", "commerces"], featured: true,
  },
  {
    slug: "neon-logo", category: "neons", name: "Votre logo", kind: { fr: "Néon d’enseigne", en: "Sign neon" },
    collection: { fr: "Professionnels", en: "Trade" },
    variants: [v("60", "60 cm", "60 cm", 1690, "jusqu’à 60 cm", "up to 60 cm"), v("100", "100 cm", "100 cm", 2690, "jusqu’à 100 cm", "up to 100 cm")],
    finishes: neonColours,
    images: [stand("neon-standin-2", 1200, 609, "Néon jaune au-dessus d’un mur de fleurs dans un café", "Yellow neon above a flower wall in a café")],
    description: { fr: "Envoyez votre logo : on le trace en néon et on vous montre le rendu avant de fabriquer.", en: "Send your logo: we trace it in neon and show you the result before we make it." },
    materials: [{ fr: "Néon LED silicone", en: "Silicone LED neon" }, { fr: "Acrylique transparent ou noir", en: "Clear or black acrylic" }],
    leadDays: [5, 9], madeToOrder: true, config: { type: "neon", query: "text=CAFÉ&font=sans&color=warm&w=100" }, rooms: ["commerces", "salon-de-coiffure"],
  },
  {
    slug: "tasseaux-chene", category: "bois", name: "Atlas", kind: { fr: "Panneau à tasseaux", en: "Slat panel" },
    variants: [v("60x240", "60 × 240 cm", "60 × 240 cm", 1190, "60 × 240 cm, 1,44 m²", "60 × 240 cm, 1.44 m²"), v("120x240", "120 × 240 cm", "120 × 240 cm", 2190, "120 × 240 cm, 2,88 m²", "120 × 240 cm, 2.88 m²")],
    finishes: [{ id: "oak", label: { fr: "Chêne", en: "Oak" }, swatch: "#c9a77c" }, { id: "walnut", label: { fr: "Noyer", en: "Walnut" }, swatch: "#7a5238", delta: 200 }, { id: "black", label: { fr: "Noir", en: "Black" }, swatch: "#2b2420" }],
    images: [stand("bois-standin-1", 928, 1152, "Mur en tasseaux de chêne derrière un canapé", "Oak slat wall behind a sofa"), stand("bois-standin-2", 928, 1152, "Tasseaux de chêne et arche moucharabieh", "Oak slats around a mashrabiya arch")],
    description: { fr: "Des tasseaux plaqués bois sur un feutre acoustique noir. Ils réchauffent un mur et calment l’écho.", en: "Wood-veneer slats on black acoustic felt. They warm a wall and soften echo." },
    materials: [{ fr: "MDF plaqué bois véritable", en: "Real wood-veneer MDF" }, { fr: "Feutre acoustique PET 9 mm", en: "9 mm PET acoustic felt" }],
    leadDays: [4, 7], madeToOrder: false, config: { type: "wood", query: "style=slats&wood=oak&w=120&h=240" }, rooms: ["salon", "chambre", "bureau"], featured: true,
  },
  {
    slug: "claustra-moucharabieh", category: "bois", name: "Moucharabieh", kind: { fr: "Claustra découpé CNC", en: "CNC-cut screen" },
    variants: [v("60x120", "60 × 120 cm", "60 × 120 cm", 990, "60 × 120 cm"), v("90x180", "90 × 180 cm", "90 × 180 cm", 1890, "90 × 180 cm")],
    finishes: [{ id: "oak", label: { fr: "Bois naturel", en: "Natural wood" }, swatch: "#c9a77c" }, { id: "white", label: { fr: "Blanc", en: "White" }, swatch: "#f2eee6" }, { id: "black", label: { fr: "Noir", en: "Black" }, swatch: "#2b2420" }],
    images: [img(PHOTOS.prayerCorner), stand("bois-standin-2", 928, 1152, "Arche moucharabieh découpée dans un mur de tasseaux", "Cut mashrabiya arch in a slat wall")],
    description: { fr: "Un motif traditionnel découpé à la CNC dans notre atelier, en décor mural ou en séparation.", en: "A traditional pattern cut on our CNC, as wall decor or a room divider." },
    materials: [{ fr: "MDF 10 mm peint ou plaqué", en: "10 mm painted or veneered MDF" }],
    leadDays: [5, 8], madeToOrder: true, config: { type: "wood", query: "style=screen&wood=oak&w=90&h=180" }, rooms: ["entree", "salon", "commerces"],
  },
  {
    slug: "papier-peint-arches", category: "papier-peint", name: "Arches", kind: { fr: "Papier peint", en: "Wallpaper" },
    variants: [v("roll", "Rouleau 0,53 × 10 m", "Roll 0.53 × 10 m", 390, "5,3 m² par rouleau", "5.3 m² per roll"), v("wall", "Pan de mur jusqu’à 10 m²", "Wall up to 10 m²", 1690, "posé, jusqu’à 10 m²", "hung, up to 10 m²")],
    finishes: [{ id: "terracotta", label: { fr: "Terre cuite", en: "Terracotta" }, swatch: "#c5734f" }, { id: "sage", label: { fr: "Sauge", en: "Sage" }, swatch: "#9caf88" }, { id: "sand", label: { fr: "Sable", en: "Sand" }, swatch: "#dcc7a5" }],
    images: [stand("pp-standin-1", 928, 1152, "Papier peint à arches terre cuite", "Terracotta arch wallpaper")],
    description: { fr: "Un motif d’arches doux, intissé lavable. La pose est proposée à Oujda.", en: "A soft arch pattern on washable non-woven paper. Hanging is offered in Oujda." },
    materials: [{ fr: "Intissé 150 g/m², lavable", en: "150 g/m² washable non-woven" }],
    leadDays: [3, 6], madeToOrder: false, config: { type: "wallpaper", query: "pattern=arches&color=terracotta" }, rooms: ["salon", "chambre", "entree"], featured: true,
  },
  {
    slug: "papier-peint-zellige", category: "papier-peint", name: "Zellige", kind: { fr: "Papier peint", en: "Wallpaper" },
    variants: [v("roll", "Rouleau 0,53 × 10 m", "Roll 0.53 × 10 m", 420, "5,3 m² par rouleau", "5.3 m² per roll")],
    finishes: [{ id: "green", label: { fr: "Vert", en: "Green" }, swatch: "#3f6b5a" }, { id: "blue", label: { fr: "Bleu de Fès", en: "Fez blue" }, swatch: "#2f5d8a" }],
    images: [stand("pp-standin-2", 1264, 848, "Papier peint géométrique façon zellige, sable et vert", "Sand and green zellige-style wallpaper")],
    description: { fr: "L’étoile du zellige en papier peint, pour une entrée ou une cuisine.", en: "The zellige star as wallpaper, for a hallway or a kitchen." },
    materials: [{ fr: "Intissé lessivable", en: "Scrubbable non-woven" }],
    leadDays: [3, 6], madeToOrder: false, config: { type: "wallpaper", query: "pattern=zellige&color=green" }, rooms: ["entree", "commerces"],
  },
  {
    slug: "tableau-pivoine", category: "tableaux", name: "Pivoine", kind: { fr: "Tableau en relief", en: "Textured painting" },
    variants: [v("60x80", "60 × 80 cm", "60 × 80 cm", 1290, "60 × 80 cm"), v("90x120", "90 × 120 cm", "90 × 120 cm", 2190, "90 × 120 cm")],
    images: [img(PHOTOS.artPeony), img(PHOTOS.artGoldFlowers)],
    description: { fr: "Peint à la main, en relief, rehaussé à la feuille d’or. Chaque pièce est unique.", en: "Hand-painted in relief, highlighted with gold leaf. Each piece is one of a kind." },
    materials: [{ fr: "Toile coton sur châssis bois", en: "Cotton canvas on a wooden stretcher" }, { fr: "Enduit, acrylique, feuille d’or", en: "Plaster, acrylic, gold leaf" }],
    leadDays: [7, 12], madeToOrder: true, config: { type: "art", query: "art=peony&w=60&h=80&frame=brass" }, rooms: ["salon", "chambre"], featured: true,
  },
  {
    slug: "tableau-arbre-or", category: "tableaux", name: "Arbre d’or", kind: { fr: "Tableau", en: "Painting" },
    variants: [v("50x70", "50 × 70 cm", "50 × 70 cm", 890, "50 × 70 cm"), v("70x100", "70 × 100 cm", "70 × 100 cm", 1390, "70 × 100 cm")],
    images: [img(PHOTOS.artTree)], description: { fr: "Un arbre aux feuilles dorées, dans un cadre fin.", en: "A tree with golden leaves in a slim frame." },
    materials: [{ fr: "Toile, acrylique, dorure", en: "Canvas, acrylic, gilding" }], leadDays: [3, 5], madeToOrder: false, config: { type: "art", query: "art=tree&w=50&h=70&frame=black" }, rooms: ["salon", "bureau"],
  },
  {
    slug: "tableau-medina", category: "tableaux", name: "Bab", kind: { fr: "Tableau", en: "Painting" },
    variants: [v("60x80", "60 × 80 cm", "60 × 80 cm", 1190, "60 × 80 cm")],
    images: [img(PHOTOS.artMedina)], description: { fr: "La foule devant une porte de médina, en couleurs chaudes.", en: "A crowd at a medina gate, in warm colours." },
    materials: [{ fr: "Toile, acrylique", en: "Canvas, acrylic" }], leadDays: [3, 5], madeToOrder: false, config: { type: "art", query: "art=medina&w=60&h=80&frame=oak" }, rooms: ["bureau", "salon", "commerces"],
  },
  {
    slug: "tableau-votre-photo", category: "tableaux", name: "Votre image", kind: { fr: "Impression sur toile", en: "Canvas print" },
    collection: { fr: "Sur mesure", en: "Made to measure" },
    variants: [v("40x60", "40 × 60 cm", "40 × 60 cm", 590, "40 × 60 cm"), v("60x90", "60 × 90 cm", "60 × 90 cm", 890, "60 × 90 cm"), v("90x120", "90 × 120 cm", "90 × 120 cm", 1390, "90 × 120 cm")],
    images: [img(PHOTOS.artBlue), img(PHOTOS.artBoat)], description: { fr: "Envoyez une photo, un dessin ou une image trouvée : on l’imprime sur toile tendue et on l’encadre.", en: "Send a photo, a drawing or an image you found: we print it on stretched canvas and frame it." },
    materials: [{ fr: "Toile 380 g, encres pigmentaires", en: "380 g canvas, pigment inks" }, { fr: "Châssis bois 2 cm", en: "2 cm wooden stretcher" }],
    leadDays: [3, 6], madeToOrder: true, config: { type: "art", query: "w=60&h=90&frame=black" }, rooms: ["salon", "chambre", "bureau"],
  },
  {
    slug: "coin-priere-cnc", category: "sur-mesure", name: "Coin prière", kind: { fr: "Organiseur découpé CNC", en: "CNC-cut organiser" },
    variants: [v("std", "Modèle atelier", "Atelier model", 790, "45 × 60 cm")],
    finishes: [{ id: "oak", label: { fr: "Bois naturel", en: "Natural wood" }, swatch: "#c9a77c" }, { id: "white", label: { fr: "Blanc", en: "White" }, swatch: "#f2eee6" }],
    images: [img(PHOTOS.prayerCorner)], description: { fr: "Tapis, chapelet et Coran rangés au même endroit, dans un bois ajouré.", en: "Prayer mat, beads and Quran kept in one place, in pierced wood." },
    materials: [{ fr: "MDF 10 mm", en: "10 mm MDF" }], leadDays: [4, 7], madeToOrder: true, rooms: ["chambre", "entree"],
  },
];

export const productUrl = (lang: string, slug: string) => `/${lang}/produit/${slug}`;
export const minPrice = (p: Product) => Math.min(...p.variants.map((x) => x.price));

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

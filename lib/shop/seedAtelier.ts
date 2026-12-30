// What the atelier makes to measure for one wall (CON-457): TV walls, room dividers, hallway sets, cladding,
// lit mirrors, and the single pieces a wall is made of (CON-167). The list follows the families the owner sent on
// 2026-12-25; the prices are his list of 2026-12-30, worked out by lib/shop/pricing.ts so the shop, the wall
// composer and the 3D studio agree. What his list does not cover stays at 0 DH, shown "on quote" (onQuote, ./catalog).

import type { OptionGroup, Product, T, Variant } from "./catalog";
import { START, type Wall, choose, studioAddress } from "@/lib/boiserie";
import { FRESH } from "./fresh";
import { packWall } from "./packs";
import { DEFAULT_RATES, cladPrice, glassPrice, mirrorPrice, nichePrice, wallPrice } from "./pricing";

const size = (id: string, fr: string, en = fr, price = 0): Variant => ({ id, label: { fr, en }, price, dims: { fr, en } });
const wide = (cm: number) => size(String(cm), `${cm} cm de large`, `${cm} cm wide`);
const say = (fr: string, en: string): T => ({ fr, en });
const value = (id: string, fr: string, en: string, swatch?: string) => ({ id, label: say(fr, en), ...(swatch ? { swatch } : {}) });

const TONES = {
  walnut: value("walnut", "Noyer", "Walnut", "#7a5238"), oak: value("oak", "Chêne", "Oak", "#c9a77c"),
  grey: value("grey", "Gris", "Grey", "#8d8c8a"), black: value("black", "Noir", "Black", "#2b2420"),
};
/** the wood tone, the one in the pictures first */
const wood = (...ids: (keyof typeof TONES)[]): OptionGroup => ({ id: "wood", label: say("Teinte du bois", "Wood tone"), studio: "mw", values: ids.map((id) => ({ ...TONES[id], ...(id === "grey" ? { studio: "oak-grey" } : {}) })) });
/** the piece as the wall composer would draw it, for "see it in 3D": the size and the wood chosen on its page are written over it */
const made = (patch: Partial<Wall>): Product["config"] => ({ type: "wood", query: studioAddress(choose({ ...START, mirror: "none" }, patch).wall).replace("type=wood&", "") });
const mirror = (query: string): Product["config"] => ({ type: "mirror", query });
const light: OptionGroup = { id: "light", label: say("Lumière", "Light"), studio: "k", values: [value("warm", "Blanc chaud", "Warm white", "#ffd49a"), value("neutral", "Blanc neutre", "Neutral white", "#fff0dc")] };
// the 3D view draws the wall in one finish, so it does not show this one (looks: false)
const panel: OptionGroup = { id: "panel", label: say("Panneau de la TV", "TV panel"), looks: false, values: [value("white", "Effet marbre blanc", "White marble look", "#ece9e4"), value("dark", "Effet marbre noir", "Black marble look", "#33312f"), value("plain", "Bois", "Wood", "#8a6446")] };

/** lit mirrors by their size, at the m² rate */
const litSize = (w: number, h: number) => size(`${w}x${h}`, `${w} × ${h} cm`, undefined, mirrorPrice(w, h, true));
const R = DEFAULT_RATES.wood;
/** anti-fog, on every lit mirror. The supplement is the one the round mirror already had: the owner has not given his */
export const FOG: OptionGroup = { id: "antifog", label: say("Anti-buée", "Anti-fog"), studio: "fog", looks: false, values: [{ ...value("no", "Sans", "Without"), studio: null }, { ...value("yes", "Avec anti-buée", "With anti-fog"), delta: 450, studio: "1" }] };
/** a light that is an extra */
const extraLed = (delta: number): OptionGroup => ({ id: "led", label: say("LED", "LED"), looks: false, values: [value("no", "Sans LED", "Without LED"), { ...value("yes", "Avec LED", "With LED"), delta }] });
/** the colours the atelier's drawers and niches come in */
const COLOURS: OptionGroup = { id: "colour", label: say("Couleur", "Colour"), looks: false, values: [value("sonoma", "Sonoma", "Sonoma oak", "#cdae86"), value("barreau", "Barreau", "Barreau", "#8a6446"), value("white", "Blanc", "White", "#f2eee6"), value("black", "Noir", "Black", "#2b2420")] };
/** a set at the price of its parts less the set discount, for each width */
const pack = (slug: string, config: Product["config"], widths: [number, string?][]): Variant[] => widths.map(([w, tv]) => {
  const total = wallPrice(packWall(slug, config!, String(w))!).total;
  return tv ? size(String(w), `TV ${tv}″ (${w} cm)`, `${tv}″ TV (${w} cm)`, total) : { ...wide(w), price: total };
});

const STRIP = say("Bande de 1 cm : dorée, argentée ou noire", "1 cm strip: gold, silver or black");
const FRAMES: OptionGroup = { id: "strip", label: say("Contour", "Edge"), looks: false, studio: "f", values: [value("brass", "Doré", "Gold", "#a8865a"), value("silver", "Argenté", "Silver", "#c3c7cb"), value("black", "Noir", "Black", "#2b2420")] };
const FOG2 = (n: number): OptionGroup => ({ ...FOG, values: FOG.values.map((v) => (v.delta ? { ...v, delta: v.delta * n } : v)) });
/** several mirrors sold together, each at its own price */
const several = (n: number, w: number, h: number) => size(`${n}x${w}x${h}`, `${n} × (${w} × ${h} cm)`, undefined, n * mirrorPrice(w, h));

const time = { leadDays: [10, 20] as [number, number], madeToOrder: true };
const LED = say("Bandeau LED, transformateur caché", "LED strip, hidden power supply");
const FITTED = say("Mesures et pose par l’atelier", "Measured and fitted by the atelier");

const LIST: Omit<Product, "images">[] = [
  {
    slug: "mur-tv-niche", config: made({ work: "tv", wood: "walnut", storage: ["niches", "doors", "soft"] }), category: "bois", name: "Toubkal", kind: say("Mur TV à niches éclairées", "TV wall with lit niches"),
    variants: [wide(240), wide(300), wide(360)], options: [wood("walnut", "oak", "grey", "black"), panel],
    description: say("Un panneau effet marbre décollé du mur, la lumière tout autour, une colonne de niches éclairées et un meuble suspendu. Les câbles disparaissent derrière.", "A marble-look panel held off the wall with light all around it, a column of lit niches and a floating cabinet. The cables disappear behind."),
    materials: [say("Panneau effet marbre", "Marble-look panel"), say("Tasseaux et niches ton bois", "Wood-tone slats and niches"), LED, FITTED], rooms: ["salon", "chambre"], featured: true, ...time,
  },
  {
    slug: "mur-tv-tasseaux", config: made({ work: "tv", wood: "oak", storage: ["drawers", "soft"] }), category: "bois", name: "Ifrane", kind: say("Mur TV à tasseaux", "Slatted TV wall"),
    variants: [wide(200), wide(260), wide(320)], options: [wood("oak", "walnut", "grey", "black"), panel],
    description: say("Deux pans de tasseaux du sol au plafond, un fond effet marbre au milieu et un long meuble suspendu en noir brillant. Net, sans un fil qui dépasse.", "Two runs of slats from floor to ceiling, a marble-look back in the middle and a long floating cabinet in gloss black. Clean, with no cable in sight."),
    materials: [say("Tasseaux sur fond noir", "Slats on a black backing"), say("Fond effet marbre", "Marble-look back"), say("Meuble suspendu laqué", "Lacquered floating cabinet"), FITTED], rooms: ["salon"], ...time,
  },
  {
    slug: "bardage-mural", config: made({ work: "mur", panel: "clad", wood: "walnut", width: 200, height: 280, light: [] }), category: "bois", name: "Cèdre", kind: say("Bardage mural PVC ou bois", "Wall cladding, PVC or wood"),
    variants: [120, 150, 200, 250, 300, 400].map((w) => size(`${w}x280`, `${w} × 280 cm`, undefined, cladPrice(w, 280))),
    options: [{ id: "matter", label: say("Matière", "Material"), looks: false, values: [value("pvc", "PVC", "PVC"), value("wood", "Bois", "Wood")] }, extraLed(R.wallLed), wood("walnut", "oak", "grey", "black")],
    description: say("Des lames rainurées qui couvrent un mur entier, du sol au plafond. En PVC pour les pièces humides et les passages, en bois pour le salon et la chambre. La pose est comprise dans le prix.", "Grooved boards that cover a whole wall, floor to ceiling. In PVC for damp rooms and busy passages, in wood for the living room and bedroom. Fitting is included in the price."),
    materials: [say("Lames PVC ou bois, au choix", "PVC or wood boards, your choice"), FITTED], rooms: ["salon", "entree", "commerces"], ...time,
  },
  {
    slug: "separation-niches", config: made({ work: "separation", wood: "oak", storage: ["niches"] }), category: "bois", name: "Moulouya", kind: say("Séparation à niches", "Room divider with niches"),
    variants: [wide(90), wide(120), wide(160)], options: [wood("oak", "walnut", "black")],
    description: say("Des lames verticales du sol au plafond, avec des niches posées à des hauteurs différentes. Elle sépare l’entrée du salon et laisse passer le jour.", "Vertical slats from floor to ceiling, with niches set at different heights. It parts the hallway from the living room and lets the daylight through."),
    materials: [say("Lames et niches ton bois", "Wood-tone slats and niches"), say("Fixée au sol et au plafond", "Fixed to floor and ceiling"), FITTED], rooms: ["entree", "salon", "commerces"], featured: true, ...time,
  },
  {
    slug: "separation-ajouree", config: made({ work: "separation", panel: "smooth", wood: "walnut", storage: ["niches"] }), category: "bois", name: "Todgha", kind: say("Séparation à étagères", "Open-shelf room divider"),
    variants: [wide(80), wide(110), wide(140)], options: [wood("walnut", "oak", "black")],
    description: say("Des casiers ouverts décalés entre deux montants fins. On y pose une plante, des livres, un bol, et la pièce reste ouverte.", "Open boxes staggered between two slim posts. Set a plant, some books or a bowl in them, and the room stays open."),
    materials: [say("Casiers et montants ton bois", "Wood-tone boxes and posts"), FITTED], rooms: ["entree", "salon", "bureau"], ...time,
  },
  {
    slug: "entree-lune", config: made({ work: "entree", wood: "oak", mirror: "round" }), category: "bois", name: "Dar", kind: say("Entrée avec miroir rond", "Hallway set, round mirror"),
    variants: pack("entree-lune", made({ work: "entree", wood: "oak", mirror: "round" }), [[120], [140], [180]]), options: [wood("oak", "walnut", "black"), light],
    description: say("Un pan de tasseaux, un grand miroir rond rétroéclairé et une console suspendue à deux tiroirs. Les clés, le courrier et un dernier regard avant de sortir.", "A run of slats, a large round backlit mirror and a floating console with two drawers. Keys, post and a last look before you leave."),
    materials: [say("Tasseaux ton bois", "Wood-tone slats"), say("Miroir rond rétroéclairé", "Round backlit mirror"), say("Console suspendue, deux tiroirs", "Floating console, two drawers"), FITTED], rooms: ["entree"], featured: true, fragile: true, ...time,
  },
  {
    slug: "entree-demi-lune", config: made({ work: "entree", wood: "walnut", mirror: "halfmoon" }), category: "bois", name: "Hilal", kind: say("Entrée avec miroir demi-lune", "Hallway set, half-moon mirror"),
    variants: pack("entree-demi-lune", made({ work: "entree", wood: "walnut", mirror: "halfmoon" }), [[120], [150], [180]]), options: [wood("walnut", "oak", "black"), light],
    description: say("Un miroir en demi-lune qui touche les tasseaux, la lumière sur son arrondi et une console suspendue. La moitié du cercle, tout l’effet.", "A half-moon mirror that meets the slats, light along its curve and a floating console. Half the circle, all the effect."),
    materials: [say("Tasseaux ton bois", "Wood-tone slats"), say("Miroir demi-lune rétroéclairé", "Half-moon backlit mirror"), say("Console suspendue", "Floating console"), FITTED], rooms: ["entree"], fragile: true, ...time,
  },
  {
    slug: "miroir-hollywood", config: mirror("r=bedroom&s=rect&w=100&h=80&f=none&l=bulbs"), category: "miroirs", name: "Étoile", kind: say("Miroir Hollywood à ampoules", "Hollywood mirror with bulbs"),
    variants: [size("80x60", "80 × 60 cm"), size("100x80", "100 × 80 cm"), size("120x80", "120 × 80 cm")], options: [light],
    description: say("Des ampoules tout autour du visage, sans ombre, pour se maquiller comme en loge. Pour une coiffeuse à la maison ou un salon de beauté.", "Bulbs all around the face, with no shadow, to make up like backstage. For a dressing table at home or a beauty salon."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Cadre blanc mat", "Matt white frame"), say("Ampoules LED", "LED bulbs")], rooms: ["chambre", "salon-de-coiffure"], fragile: true, ...time,
  },
  {
    slug: "miroir-rectangle-led", config: mirror("r=bath&s=rect&w=100&h=70&f=none&l=back"), category: "miroirs", name: "Nour", kind: say("Miroir rectangulaire rétroéclairé", "Rectangular backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [litSize(80, 60), litSize(100, 70), litSize(120, 80)], options: [light, FOG],
    description: say("Le miroir de vasque le plus simple : un rectangle net, la lumière qui déborde des quatre côtés. À la largeur exacte de votre meuble.", "The simplest basin mirror: a clean rectangle with light spilling from all four sides. Cut to the exact width of your vanity."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain"], fragile: true, ...time,
  },
  {
    slug: "miroir-goutte-led", config: mirror("r=bath&s=drop&w=60&h=95&f=none&l=back"), category: "miroirs", name: "Goutte", kind: say("Miroir goutte rétroéclairé", "Drop-shaped backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [litSize(50, 80), litSize(60, 95)], options: [light, FOG],
    description: say("Étroit en haut, large en bas, comme un galet dressé. La lumière chaude sort de derrière et pose le miroir au-dessus de la vasque.", "Narrow at the top, wide at the bottom, like a pebble stood on end. Warm light from behind sets the mirror above the basin."),
    materials: [say("Verre argenté 5 mm, bord poli", "5 mm silvered glass, polished edge"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain", "entree"], fragile: true, ...time,
  },
  {
    slug: "miroir-nuage-led", config: mirror("r=bath&s=cloud&w=120&h=80&f=none&l=back"), category: "miroirs", name: "Nuage", kind: say("Miroir nuage rétroéclairé", "Cloud-shaped backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [litSize(90, 60), litSize(120, 80)], options: [light, FOG],
    description: say("Une forme libre, en largeur, avec son halo de lumière. Au-dessus d’une vasque ou d’une double vasque.", "A free shape, wide, with its halo of light. Above one basin or two."),
    materials: [say("Verre argenté 5 mm, découpé à la forme", "5 mm silvered glass, cut to shape"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain"], fragile: true, ...time,
  },
  {
    slug: "miroir-salon-logo", config: mirror("r=salon&s=arch&w=80&h=180&f=none&l=back"), category: "miroirs", name: "Arcade", kind: say("Miroir de salon avec logo", "Salon mirror with your logo"), collection: say("Professionnels", "Trade"),
    variants: [size("70x160", "70 × 160 cm"), size("80x180", "80 × 180 cm")], options: [light],
    description: say("Une arche lumineuse par poste de coiffage, avec le nom de votre salon gravé dans le verre et éclairé. Un poste ou toute la rangée.", "A lit arch for each styling station, with your salon’s name etched in the glass and lit. One station or the whole row."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Logo gravé, éclairé par l’arrière", "Etched logo, lit from behind"), say("Ruban LED", "LED strip"), FITTED], rooms: ["salon-de-coiffure", "commerces"], fragile: true, ...time,
  },
  // the set: the wall, its light, a drawer and a lit niche, wide enough for the television
  {
    slug: "mur-tv-complet", config: made({ work: "tv", wood: "oak", tv: null, storage: ["niches", "drawers", "soft"], light: ["top", "niches", "under", "edge", "tv"] }), category: "bois", name: "Azrou", kind: say("Ensemble mur TV complet", "Complete TV wall set"),
    variants: pack("mur-tv-complet", made({ work: "tv", wood: "oak", tv: null, storage: ["niches", "drawers", "soft"], light: ["top", "niches", "under", "edge", "tv"] }), [[135, "43"], [160, "55"], [180, "65"], [205, "75"]]), options: [wood("oak", "walnut", "black")],
    description: say("Tout le mur en une fois : le bardage à la taille de votre télé, la lumière autour, un tiroir suspendu et une niche éclairée. Moins cher que les pièces achetées une par une.", "The whole wall in one go: cladding sized to your TV, light all around, a floating drawer and a lit niche. It costs less than buying the pieces one by one."),
    materials: [say("Bardage ton bois, pose comprise", "Wood-tone cladding, fitting included"), say("Tiroir suspendu de 1 m", "1 m floating drawer"), say("Niche de 1 m avec LED", "1 m niche with LED"), LED], rooms: ["salon", "chambre"], featured: true, ...time,
  },
  {
    slug: "entree-demi-lune-bois", config: made({ work: "entree", wood: "walnut", mirror: "halfmoon", unit: false, storage: [] }), category: "bois", name: "Nisf", kind: say("Miroir demi-lune et bois", "Half-moon mirror cut by the wood"),
    variants: pack("entree-demi-lune-bois", made({ work: "entree", wood: "walnut", mirror: "halfmoon", unit: false, storage: [] }), [[100], [120], [150]]), options: [wood("walnut", "oak", "black"), FOG],
    description: say("Le pan de bois coupe le miroir net, en deux : une moitié de lune éclairée d’un côté, les tasseaux de l’autre.", "The wood panel cuts the mirror clean in two: half a moon, lit, on one side, the slats on the other."),
    materials: [say("Bardage ton bois, pose comprise", "Wood-tone cladding, fitting included"), say("Miroir demi-lune rétroéclairé", "Half-moon backlit mirror"), LED], rooms: ["entree", "salon"], fragile: true, ...time,
  },
  {
    slug: "tiroir-suspendu", category: "bois", name: "Tiroir", kind: say("Tiroir suspendu", "Floating drawer"),
    variants: [size("100", "100 × 22 × 30 cm", undefined, R.drawer)], options: [COLOURS],
    description: say("Un tiroir fixé au mur, sans pied : 100 cm de large, 22 de haut, 30 de profondeur. Sous une télé, dans une entrée, ou plusieurs côte à côte.", "A drawer fixed to the wall, with no legs: 100 cm wide, 22 high, 30 deep. Under a TV, in a hallway, or several side by side."),
    materials: [say("Panneau décor, quatre couleurs", "Decor board, four colours"), say("Fermeture amortie", "Soft close")], rooms: ["entree", "salon", "chambre"], ...time,
  },
  {
    slug: "niche-murale", category: "bois", name: "Niche", kind: say("Niche murale", "Wall niche"),
    variants: [100, 150, 200].map((h) => size(String(h), `${h} × 30 × 30 cm`, undefined, nichePrice(30, h))), options: [extraLed(R.nicheLed), COLOURS],
    description: say("Une niche ouverte de 30 cm de large et 30 de profondeur, debout ou couchée. Avec une LED à l’intérieur, elle devient une vitrine. La vitre se commande à part.", "An open niche 30 cm wide and 30 deep, upright or lying down. With an LED inside it becomes a display. The glass is ordered separately."),
    materials: [say("Panneau décor, quatre couleurs", "Decor board, four colours"), say("Ruban LED en option", "Optional LED strip")], rooms: ["salon", "entree", "chambre", "bureau"], ...time,
  },
  {
    slug: "vitre-niche", category: "bois", name: "Vitre", kind: say("Vitre pour niche", "Glass for a niche"),
    variants: [size("100", "Jusqu’à 1 m", "Up to 1 m", glassPrice(100)), size("200", "De 1 à 2 m", "From 1 to 2 m", glassPrice(200)), size("300", "Plus de 2 m", "Over 2 m", glassPrice(300))],
    description: say("La vitre qui ferme une niche et protège ce qu’on y expose. Coupée à la mesure exacte de la vôtre.", "The glass that closes a niche and protects what you display. Cut to the exact size of yours."),
    materials: [say("Verre coupé et poli à l’atelier", "Glass cut and polished in the atelier")], rooms: ["salon", "entree", "commerces"], fragile: true, ...time,
  },
  {
    slug: "miroir-duo", category: "miroirs", name: "Duo", kind: say("Deux miroirs assortis", "Pair of matching mirrors"),
    variants: [several(2, 40, 120), several(2, 50, 150)], options: [extraLed(2 * DEFAULT_RATES.mirror.ledM2), FRAMES, FOG2(2)],
    description: say("Deux miroirs de la même forme, posés côte à côte. Ils ouvrent un couloir ou encadrent une console.", "Two mirrors of the same shape, side by side. They open up a hallway or frame a console."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), STRIP], rooms: ["entree", "salon", "chambre"], fragile: true, ...time,
  },
  {
    slug: "miroir-trio", category: "miroirs", name: "Trio", kind: say("Trois miroirs assortis", "Three matching mirrors"),
    variants: [several(3, 30, 120), several(3, 40, 160)], options: [extraLed(3 * DEFAULT_RATES.mirror.ledM2), FRAMES, FOG2(3)],
    description: say("Trois hauts miroirs à intervalles réguliers. Au-dessus d’un canapé ou d’une table, ils remplacent un grand tableau.", "Three tall mirrors, evenly spaced. Above a sofa or a table, they take the place of a large painting."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), STRIP], rooms: ["salon", "entree", "commerces"], featured: true, fragile: true, ...time,
  },
  {
    slug: "miroir-vagues-jumelles", category: "miroirs", name: "Confluence", kind: say("Paire de miroirs vague", "Pair of wavy mirrors"),
    variants: [several(2, 40, 120), several(2, 50, 150)], options: [extraLed(2 * DEFAULT_RATES.mirror.ledM2), FRAMES, FOG2(2)],
    description: say("La vague de l’un entre dans le creux de l’autre, comme le yin et le yang. Deux miroirs coupés dans la même courbe, séparés d’un trait.", "The wave of one fits the hollow of the other, like yin and yang. Two mirrors cut along the same curve, a thin line apart."),
    materials: [say("Verre argenté 5 mm, coupé dans la même courbe", "5 mm silvered glass, cut along one curve"), STRIP], rooms: ["entree", "salon", "chambre"], featured: true, fragile: true, ...time,
  },
  {
    // the owner gave no price for the stand: on quote until he does
    slug: "miroir-sur-support", config: mirror("r=bedroom&s=arch&w=80&h=180&m=floor&f=brass&t=thin"), category: "miroirs", name: "Debout", kind: say("Miroir sur support, posé au sol", "Standing mirror on a support"),
    variants: [size("60x160", "60 × 160 cm"), size("80x180", "80 × 180 cm")], options: [FRAMES],
    description: say("Un miroir en pied qui tient seul sur son support, sans percer le mur. On le déplace quand la pièce change.", "A full-length mirror that stands on its own support, with no hole in the wall. Move it when the room changes."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Support au sol", "Floor support"), STRIP], rooms: ["chambre", "entree", "commerces"], fragile: true, ...time,
  },
];

export const ATELIER_PRODUCTS: Product[] = LIST.map((p) => ({ ...p, images: [...FRESH[p.slug]] }));

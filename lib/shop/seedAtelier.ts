// What the atelier makes to measure for one wall (CON-457): TV walls, room dividers, hallway sets, cladding,
// lit mirrors, and the single pieces a wall is made of (CON-167). The list follows the families the owner sent on
// 2026-12-25; the prices are his list of 2026-12-30, worked out by lib/shop/pricing.ts so the shop, the wall
// composer and the 3D studio agree. What his list does not cover stays at 0 DH, shown "on quote" (onQuote, ./catalog).

import type { OptionGroup, Product, T, Variant } from "./catalog";
import { START, type Wall, choose, studioAddress } from "@/lib/boiserie";
import { FRESH } from "./fresh";
import { packWall } from "./packs";
import { DEFAULT_RATES, LOGO, SANDBLAST, bouclePrice, cladPrice, glassPrice, mirrorPrice, nichePrice, wallPrice } from "./pricing";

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
/** a light that is an extra */
const extraLed = (delta: number): OptionGroup => ({ id: "led", label: say("LED", "LED"), looks: false, values: [value("no", "Sans LED", "Without LED"), { ...value("yes", "Avec LED", "With LED"), delta }] });
/** the colours the atelier's drawers and niches come in */
const COLOURS: OptionGroup = { id: "colour", label: say("Couleur", "Colour"), values: [value("sonoma", "Sonoma", "Sonoma oak", "#cdae86"), value("barreau", "Barreau (bois foncé)", "Barreau (dark wood)", "#4a3226"), value("white", "Blanc", "White", "#f2eee6"), value("black", "Noir", "Black", "#2b2420")] };
/** a set at the price of its parts less the set discount, for each width */
const pack = (slug: string, config: Product["config"], widths: [number, string?][]): Variant[] => widths.map(([w, tv]) => {
  const total = wallPrice(packWall(slug, config!, String(w))!).total;
  return tv ? size(String(w), `TV ${tv}″ (${w} cm)`, `${tv}″ TV (${w} cm)`, total) : { ...wide(w), price: total };
});

const STRIP = say("Bande de 1 cm : dorée, argentée ou noire", "1 cm strip: gold, silver or black");
const FRAMES: OptionGroup = { id: "strip", label: say("Contour", "Edge"), studio: "f", values: [value("brass", "Doré", "Gold", "#a8865a"), value("silver", "Argenté", "Silver", "#c3c7cb"), value("black", "Noir", "Black", "#2b2420")] };
/** several mirrors sold together, each at its own price */
const several = (n: number, w: number, h: number) => size(`${n}x${w}x${h}`, `${n} × (${w} × ${h} cm)`, undefined, n * mirrorPrice(w, h));

/** mirrors of different sizes sold together, each at its own price; `lit` counts the light behind every one */
const group = (id: string, sizes: [number, number][], lit = false) => {
  const names = sizes.map(([w, h]) => (w === h ? `Ø ${w}` : `${w} × ${h}`));
  const each = [...new Set(names)].map((n) => { const times = names.filter((x) => x === n).length; return times > 1 ? `${times} × (${n})` : n; }).join(" + ");
  return size(id, `${each} cm`, undefined, sizes.reduce((sum, [w, h]) => sum + mirrorPrice(w, h, lit), 0));
};
const same = (n: number, w: number, h: number, lit = false) => size(`${n}x${w}x${h}`, `${n} × (${w} × ${h} cm)`, undefined, n * mirrorPrice(w, h, lit));
const GLASS = say("Verre argenté 5 mm, bord poli", "5 mm silvered glass, polished edge");
/** a set with its light, or with a strip and the light as an extra */
const lit = (slug: string, name: string, kind: T, variants: Variant[], description: T, rooms: Product["rooms"], featured = false): Omit<Product, "images"> => (
  { slug, category: "miroirs", name, kind, variants, options: [light], description, materials: [GLASS, LED], rooms, ...(featured ? { featured } : {}), fragile: true, ...time });
const edged = (slug: string, name: string, kind: T, count: number, variants: Variant[], description: T, rooms: Product["rooms"], featured = false): Omit<Product, "images"> => (
  { slug, category: "miroirs", name, kind, variants, options: [extraLed(count * DEFAULT_RATES.mirror.ledM2), FRAMES], description, materials: [GLASS, STRIP], rooms, ...(featured ? { featured } : {}), fragile: true, ...time });

/** one lit mirror cut to a shape */
const shaped = (slug: string, name: string, kind: T, sizes: [number, number][], description: T, rooms: Product["rooms"], featured = false) => ({ ...lit(slug, name, kind, sizes.map(([w, h]) => litSize(w, h)), description, rooms, featured), materials: [say("Verre argenté 5 mm, découpé à la forme, bord poli", "5 mm silvered glass, cut to shape, polished edge"), LED] });
/** a full-length mirror with a bare edge: its light costs more on a larger one, so each size is listed with and without */
const withLight = (sizes: [number, number][], price: (w: number, h: number, led?: boolean) => number): Variant[] => [false, true].flatMap((on) => sizes.map(([w, h]) => size(`${w}x${h}${on ? "-led" : ""}`, `${w} × ${h} cm${on ? ", avec LED" : ""}`, `${w} × ${h} cm${on ? ", with LED" : ""}`, price(w, h, on))));
/** the owner's five fabrics, the one in the pictures first */
const FABRICS: OptionGroup = { id: "fabric", label: say("Couleur du tissu", "Fabric colour"), values: [value("cream", "Blanc cassé", "Off-white", "#ece4d4"), value("rose", "Rose", "Pink", "#e5b8bb"), value("black", "Noir", "Black", "#2a2726"), value("brown", "Marron", "Brown", "#6b4a35"), value("white", "Blanc", "White", "#fbfaf7")] };
const boucle = (slug: string, name: string, kind: T, description: T, featured = false): Omit<Product, "images"> => (
  { slug, category: "miroirs", name, kind, variants: withLight([[60, 160], [80, 180]], bouclePrice), options: [FABRICS], description, materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Cadre rembourré, tissu bouclé", "Padded frame, bouclé fabric")], rooms: ["chambre", "salon", "commerces"], ...(featured ? { featured } : {}), fragile: true, ...time });
const OUTLINE: OptionGroup = { id: "outline", label: say("Contour sablé", "Sandblasted outline"), looks: false, values: [value("no", "Sans contour", "Without"), { ...value("yes", "Avec contour lumineux", "With a glowing outline"), delta: SANDBLAST }] };
const ETCHED = say("Votre logo sablé dans le verre", "Your logo sandblasted into the glass");

const time = { leadDays: [10, 20] as [number, number], madeToOrder: true };
const LED = say("Bandeau LED, transformateur caché", "LED strip, hidden power supply");
const FITTED = say("Mesures et pose par l’atelier", "Measured and fitted by the atelier");

const LIST: Omit<Product, "images">[] = [
  {
    slug: "mur-tv-niche", config: made({ work: "tv", wood: "walnut", storage: ["niches", "drawers"] }), category: "bois", name: "Toubkal", kind: say("Mur TV à niches éclairées", "TV wall with lit niches"),
    variants: [wide(240), wide(300), wide(360)], options: [wood("walnut", "oak", "grey", "black"), panel],
    description: say("Un panneau effet marbre décollé du mur, la lumière tout autour, une colonne de niches éclairées et un meuble suspendu. Les câbles disparaissent derrière.", "A marble-look panel held off the wall with light all around it, a column of lit niches and a floating cabinet. The cables disappear behind."),
    materials: [say("Panneau effet marbre", "Marble-look panel"), say("Tasseaux et niches ton bois", "Wood-tone slats and niches"), LED, FITTED], rooms: ["salon", "chambre"], featured: true, ...time,
  },
  {
    slug: "mur-tv-tasseaux", config: made({ work: "tv", wood: "oak", storage: ["drawers"] }), category: "bois", name: "Ifrane", kind: say("Mur TV à tasseaux", "Slatted TV wall"),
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
    variants: [litSize(80, 60), litSize(100, 70), litSize(120, 80)], options: [light],
    description: say("Le miroir de vasque le plus simple : un rectangle net, la lumière qui déborde des quatre côtés. À la largeur exacte de votre meuble.", "The simplest basin mirror: a clean rectangle with light spilling from all four sides. Cut to the exact width of your vanity."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain"], fragile: true, ...time,
  },
  {
    slug: "miroir-goutte-led", config: mirror("r=bath&s=drop&w=60&h=95&f=none&l=back"), category: "miroirs", name: "Goutte", kind: say("Miroir goutte rétroéclairé", "Drop-shaped backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [litSize(50, 80), litSize(60, 95)], options: [light],
    description: say("Étroit en haut, large en bas, comme un galet dressé. La lumière chaude sort de derrière et pose le miroir au-dessus de la vasque.", "Narrow at the top, wide at the bottom, like a pebble stood on end. Warm light from behind sets the mirror above the basin."),
    materials: [say("Verre argenté 5 mm, bord poli", "5 mm silvered glass, polished edge"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain", "entree"], fragile: true, ...time,
  },
  {
    slug: "miroir-nuage-led", config: mirror("r=bath&s=cloud&w=120&h=80&f=none&l=back"), category: "miroirs", name: "Nuage", kind: say("Miroir nuage rétroéclairé", "Cloud-shaped backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [litSize(90, 60), litSize(120, 80)], options: [light],
    description: say("Une forme libre, en largeur, avec son halo de lumière. Au-dessus d’une vasque ou d’une double vasque.", "A free shape, wide, with its halo of light. Above one basin or two."),
    materials: [say("Verre argenté 5 mm, découpé à la forme", "5 mm silvered glass, cut to shape"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain"], fragile: true, ...time,
  },
  {
    slug: "miroir-salon-logo", config: mirror("r=salon&s=arch&w=80&h=180&f=none&l=back"), category: "miroirs", name: "Arcade", kind: say("Miroir de salon avec logo", "Salon mirror with your logo"), collection: say("Professionnels", "Trade"),
    variants: [[70, 160], [80, 180]].map(([w, h]) => size(`${w}x${h}`, `${w} × ${h} cm`, undefined, mirrorPrice(w, h, true) + LOGO)), options: [light, OUTLINE],
    description: say("Une arche lumineuse par poste de coiffage, avec le nom de votre salon gravé dans le verre et éclairé. Un poste ou toute la rangée.", "A lit arch for each styling station, with your salon’s name etched in the glass and lit. One station or the whole row."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Logo gravé, éclairé par l’arrière", "Etched logo, lit from behind"), say("Ruban LED", "LED strip"), FITTED], rooms: ["salon-de-coiffure", "commerces"], fragile: true, ...time,
  },
  // the set: the wall, its light, a drawer and a lit niche, wide enough for the television
  {
    slug: "mur-tv-complet", config: made({ work: "tv", wood: "oak", tv: null, storage: ["niches", "drawers"], light: ["top", "niches", "under", "edge", "tv"] }), category: "bois", name: "Azrou", kind: say("Ensemble mur TV complet", "Complete TV wall set"),
    variants: pack("mur-tv-complet", made({ work: "tv", wood: "oak", tv: null, storage: ["niches", "drawers"], light: ["top", "niches", "under", "edge", "tv"] }), [[135, "43"], [160, "55"], [180, "65"], [205, "75"]]), options: [wood("oak", "walnut", "black")],
    description: say("Tout le mur en une fois : le bardage à la taille de votre télé, la lumière autour, un tiroir suspendu et une niche éclairée. Moins cher que les pièces achetées une par une.", "The whole wall in one go: cladding sized to your TV, light all around, a floating drawer and a lit niche. It costs less than buying the pieces one by one."),
    materials: [say("Bardage ton bois, pose comprise", "Wood-tone cladding, fitting included"), say("Tiroir suspendu de 1 m", "1 m floating drawer"), say("Niche de 1 m avec LED", "1 m niche with LED"), LED], rooms: ["salon", "chambre"], featured: true, ...time,
  },
  {
    slug: "entree-demi-lune-bois", config: made({ work: "entree", wood: "walnut", mirror: "halfmoon", unit: false, storage: [] }), category: "bois", name: "Nisf", kind: say("Miroir demi-lune et bois", "Half-moon mirror cut by the wood"),
    variants: pack("entree-demi-lune-bois", made({ work: "entree", wood: "walnut", mirror: "halfmoon", unit: false, storage: [] }), [[100], [120], [150]]), options: [wood("walnut", "oak", "black")],
    description: say("Le pan de bois coupe le miroir net, en deux : une moitié de lune éclairée d’un côté, les tasseaux de l’autre.", "The wood panel cuts the mirror clean in two: half a moon, lit, on one side, the slats on the other."),
    materials: [say("Bardage ton bois, pose comprise", "Wood-tone cladding, fitting included"), say("Miroir demi-lune rétroéclairé", "Half-moon backlit mirror"), LED], rooms: ["entree", "salon"], fragile: true, ...time,
  },
  {
    slug: "tiroir-suspendu", category: "bois", name: "Tiroir", kind: say("Tiroir suspendu", "Floating drawer"),
    variants: [size("100", "100 × 22 × 30 cm", undefined, R.drawer)], options: [COLOURS],
    description: say("Un tiroir fixé au mur, sans pied : 100 cm de large, 22 de haut, 30 de profondeur. Sous une télé, dans une entrée, ou plusieurs côte à côte.", "A drawer fixed to the wall, with no legs: 100 cm wide, 22 high, 30 deep. Under a TV, in a hallway, or several side by side."),
    materials: [say("Panneau décor, quatre couleurs", "Decor board, four colours")], rooms: ["entree", "salon", "chambre"], ...time,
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
    variants: [several(2, 40, 120), several(2, 50, 150)], options: [extraLed(2 * DEFAULT_RATES.mirror.ledM2), FRAMES],
    description: say("Deux miroirs de la même forme, posés côte à côte. Ils ouvrent un couloir ou encadrent une console.", "Two mirrors of the same shape, side by side. They open up a hallway or frame a console."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), STRIP], rooms: ["entree", "salon", "chambre"], fragile: true, ...time,
  },
  {
    slug: "miroir-trio", category: "miroirs", name: "Trio", kind: say("Trois miroirs assortis", "Three matching mirrors"),
    variants: [several(3, 30, 120), several(3, 40, 160)], options: [extraLed(3 * DEFAULT_RATES.mirror.ledM2), FRAMES],
    description: say("Trois hauts miroirs à intervalles réguliers. Au-dessus d’un canapé ou d’une table, ils remplacent un grand tableau.", "Three tall mirrors, evenly spaced. Above a sofa or a table, they take the place of a large painting."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), STRIP], rooms: ["salon", "entree", "commerces"], featured: true, fragile: true, ...time,
  },
  {
    slug: "miroir-vagues-jumelles", category: "miroirs", name: "Confluence", kind: say("Paire de miroirs vague", "Pair of wavy mirrors"),
    variants: [several(2, 40, 120), several(2, 50, 150)], options: [extraLed(2 * DEFAULT_RATES.mirror.ledM2), FRAMES],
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
  // the pairs, trios and larger sets: our own outlines (scripts/catalogue/mirror-sets.mjs), each mirror at its price
  lit("miroir-duo-arches", "Riwaq", say("Deux miroirs arche rétroéclairés", "Pair of backlit arch mirrors"), [same(2, 60, 100, true), same(2, 70, 120, true)],
    say("Deux arches côte à côte, comme une galerie de riad. Une par vasque, chacune avec sa lumière.", "Two arches side by side, like a riad gallery. One for each basin, each with its own light."), ["salle-de-bain", "commerces"], true),
  lit("miroir-duo-ovales", "Jumeaux", say("Deux miroirs ovales rétroéclairés", "Pair of backlit oval mirrors"), [same(2, 50, 80, true), same(2, 60, 100, true)],
    say("Deux ovales debout au-dessus d’une double vasque. Leurs courbes adoucissent un long plan de toilette.", "Two upright ovals above a double basin. Their curves soften a long vanity."), ["salle-de-bain"]),
  lit("miroir-duo-rectangles", "Parallèle", say("Deux miroirs rectangulaires rétroéclairés", "Pair of backlit rectangular mirrors"), [same(2, 60, 90, true), same(2, 80, 100, true)],
    say("Deux rectangles aux angles arrondis, la même lumière des deux côtés du matin.", "Two rectangles with rounded corners, the same light on both sides of the morning."), ["salle-de-bain", "commerces"]),
  lit("miroir-duo-galets", "Oued", say("Deux miroirs galet rétroéclairés", "Pair of backlit pebble mirrors"), [group("60x90-50x65", [[60, 90], [50, 65]], true), group("75x110-60x80", [[75, 110], [60, 80]], true)],
    say("Un grand galet et un petit, posés l’un près de l’autre comme au bord de l’eau.", "One large pebble and one small, resting close together as if by the water."), ["salle-de-bain", "entree"], true),
  lit("miroir-trio-ronds", "Perles", say("Trois miroirs ronds rétroéclairés", "Three backlit round mirrors"), [group("80-56-36", [[80, 80], [56, 56], [36, 36]], true), group("100-70-45", [[100, 100], [70, 70], [45, 45]], true)],
    say("Trois ronds de plus en plus petits qui descendent sur le mur. Le soir, ils éclairent la pièce à eux seuls.", "Three circles, smaller and smaller, stepping down the wall. In the evening they light the room on their own."), ["salon", "chambre", "entree"], true),
  edged("miroir-duo-eclipse", "Éclipse", say("Deux miroirs ronds emboîtés", "Two interlocking round mirrors"), 2, [group("90-50", [[90, 90], [50, 50]]), group("110-60", [[110, 110], [60, 60]])],
    say("Le petit rond entre dans l’échancrure du grand, à un trait de distance.", "The small circle sits in the hollow of the large one, a thin line apart."), ["entree", "salon", "chambre"], true),
  edged("miroir-duo-demi-lunes", "Décalé", say("Deux miroirs demi-lune", "Two half-moon mirrors"), 2, [same(2, 50, 100), same(2, 60, 120)],
    say("Un rond coupé en deux, dont une moitié a glissé. Le décalage se règle au moment de l’accrocher.", "A circle cut in two, one half slipped down. You choose how far when it is hung."), ["entree", "chambre"]),
  edged("miroir-trio-arches", "Triptyque", say("Trois miroirs arche", "Three arch mirrors"), 3, [group("50x150-40x120", [[50, 150], [40, 120], [40, 120]]), group("60x180-50x150", [[60, 180], [50, 150], [50, 150]])],
    say("Une grande arche entre deux plus petites, alignées par le bas, comme les portes d’un vieux palais.", "A tall arch between two smaller ones, level at the foot, like the doors of an old palace."), ["salon", "entree", "commerces"], true),
  edged("miroir-trio-galets", "Archipel", say("Trois miroirs galet", "Three pebble mirrors"), 3, [group("55x85-42x65-50x65", [[55, 85], [42, 65], [50, 65]]), group("70x105-52x80-62x80", [[70, 105], [52, 80], [62, 80]])],
    say("Trois galets tous différents, au-dessus d’un canapé. Ils se touchent presque, sans jamais se ressembler.", "Three pebbles, no two alike, above a sofa. They nearly touch and never match."), ["salon", "chambre"], true),
  edged("miroir-trio-vagues", "Marée", say("Trois miroirs coupés par deux vagues", "Three mirrors cut by two waves"), 3, [size("110x120", "110 × 120 cm (3 miroirs)", "110 × 120 cm (3 mirrors)", 3 * mirrorPrice(37, 120)), size("150x150", "150 × 150 cm (3 miroirs)", "150 × 150 cm (3 mirrors)", 3 * mirrorPrice(50, 150))],
    say("Un grand rectangle coupé par deux vagues qui se suivent. Trois miroirs, un seul mouvement.", "One large rectangle cut by two waves that follow each other. Three mirrors, a single movement."), ["salon", "chambre"]),
  edged("miroir-trio-capsules", "Cascade", say("Trois miroirs capsule en escalier", "Three stepped capsule mirrors"), 3, [same(3, 30, 120), same(3, 40, 150)],
    say("Trois capsules fines qui descendent d’un cran à chaque fois. Elles suivent très bien un escalier.", "Three slim capsules, each a step lower than the last. They follow a staircase beautifully."), ["entree", "salon"]),
  edged("miroir-quatuor-rosace", "Rosace", say("Quatre quarts de rond", "Four quarter-circle mirrors"), 4, [size("120", "Ø 120 cm (4 miroirs)", "Ø 120 cm (4 mirrors)", 4 * mirrorPrice(60, 60)), size("160", "Ø 160 cm (4 miroirs)", "Ø 160 cm (4 mirrors)", 4 * mirrorPrice(80, 80))],
    say("Un grand rond en quatre quarts, séparés par une croix fine. Il passe par les portes et les escaliers où un miroir d’une pièce ne passe pas.", "A large circle in four quarters with a fine cross between them. It gets through doors and stairs where a single mirror would not."), ["salon", "entree", "commerces"], true),
  // what the owner asked for on 2026-12-30: bouclé frames, salon mirrors with a logo, cut shapes (scripts/catalogue/mirror-shapes.mjs)
  boucle("miroir-boucle-vague", "Houle", say("Miroir ondulé en tissu bouclé", "Wavy bouclé mirror"),
    say("Un cadre doux et rembourré qui ondule tout autour du verre. Posé contre le mur, il réchauffe une chambre ou une cabine d’essayage.", "A soft padded frame that ripples all around the glass. Leaning on the wall, it warms a bedroom or a fitting room."), true),
  boucle("miroir-boucle-galet", "Cocon", say("Miroir ovale en tissu bouclé", "Oval bouclé mirror"),
    say("Un grand ovale entouré de tissu bouclé, sans un seul angle. Il va avec un fauteuil ou un lit de la même matière.", "A tall oval wrapped in bouclé, without a single corner. It goes with an armchair or a bed in the same fabric.")),
  boucle("miroir-boucle-rectangle", "Douceur", say("Miroir rectangulaire en tissu bouclé", "Rectangular bouclé mirror"),
    say("Droit dehors, libre dedans : le tissu s’élargit et se resserre autour du verre.", "Straight outside, free inside: the fabric widens and narrows around the glass.")),
  {
    slug: "miroir-logo-capsule", category: "miroirs", name: "Enseigne", kind: say("Miroir capsule avec votre logo", "Capsule mirror with your logo"), collection: say("Professionnels", "Trade"),
    variants: [[70, 160], [80, 180]].map(([w, h]) => size(`${w}x${h}`, `${w} × ${h} cm`, undefined, mirrorPrice(w, h, true) + LOGO + SANDBLAST)), options: [light],
    description: say("Votre logo en haut du verre et un trait de lumière qui suit le bord. Envoyez-nous votre logo : on vous montre le tracé avant de graver.", "Your logo at the top of the glass and a line of light along the edge. Send us your logo: we show you the drawing before we etch it."),
    materials: [GLASS, ETCHED, say("Contour sablé, éclairé par l’arrière", "Sandblasted outline, lit from behind"), LED], rooms: ["salon-de-coiffure", "commerces"], featured: true, fragile: true, ...time,
  },
  {
    slug: "miroir-logo-rectangle", category: "miroirs", name: "Vitrine", kind: say("Grand miroir avec votre logo", "Large mirror with your logo"), collection: say("Professionnels", "Trade"),
    variants: [[80, 160], [90, 180]].map(([w, h]) => size(`${w}x${h}`, `${w} × ${h} cm`, undefined, mirrorPrice(w, h, true) + LOGO)), options: [light, OUTLINE],
    description: say("Un grand miroir éclairé qui porte le nom de votre salon. Vos clientes s’y prennent en photo, et votre logo est sur l’image.", "A large lit mirror that carries the name of your salon. Your clients take their picture in it, and your logo is in the shot."),
    materials: [GLASS, ETCHED, LED], rooms: ["salon-de-coiffure", "commerces"], fragile: true, ...time,
  },
  shaped("miroir-visage-led", "Profil", say("Miroir visage rétroéclairé", "Backlit face mirror"), [[60, 130], [75, 160]],
    say("Un visage de profil découpé dans le verre, dessiné par la lumière. Pour un salon de beauté ou une chambre.", "A face in profile cut from the glass and drawn by the light. For a beauty salon or a bedroom."), ["salon-de-coiffure", "chambre", "commerces"], true),
  shaped("miroir-ourson-led", "Ourson", say("Miroir ourson rétroéclairé", "Backlit teddy bear mirror"), [[70, 125], [90, 160]],
    say("Un grand ourson lumineux où l’enfant se voit de la tête aux pieds. Le soir, il sert de veilleuse.", "A large glowing bear where a child sees themselves from head to toe. In the evening it doubles as a night light."), ["chambre", "commerces"], true),
  shaped("miroir-panda-led", "Panda", say("Miroir panda rétroéclairé", "Backlit panda mirror"), [[80, 76], [100, 95]],
    say("Une tête ronde et deux petites oreilles au-dessus du lavabo. Se brosser les dents devient plus facile.", "A round head and two small ears above the basin. Brushing teeth gets easier."), ["salle-de-bain", "chambre"]),
  {
    slug: "miroir-sonboula", category: "miroirs", name: "Sonboula", kind: say("Grand miroir de forme libre", "Tall free-form mirror"),
    variants: withLight([[60, 150], [80, 180]], mirrorPrice),
    description: say("Un grand miroir aux courbes longues, comme un épi dans le vent. Sans cadre, posé contre le mur ou fixé.", "A tall mirror with long curves, like an ear of wheat in the wind. Frameless, leaning on the wall or fixed."),
    materials: [GLASS], rooms: ["entree", "salon", "chambre"], featured: true, fragile: true, ...time,
  },
  {
    slug: "miroir-grande-arche", category: "miroirs", name: "Palais", kind: say("Très grand miroir arche", "Extra-large arch mirror"),
    variants: withLight([[90, 180], [110, 200]], mirrorPrice),
    description: say("Une arche à la taille d’une porte. Posée au sol, elle double la lumière d’un salon.", "An arch the size of a doorway. Standing on the floor, it doubles the light of a living room."),
    materials: [GLASS], rooms: ["salon", "entree", "commerces"], fragile: true, ...time,
  },
  edged("miroir-duo-facettes", "Facettes", say("Deux miroirs à pans coupés", "Two faceted mirrors"), 2, [group("75x105-60x80", [[75, 105], [60, 80]]), group("95x130-75x100", [[95, 130], [75, 100]])],
    say("Deux formes taillées comme des pierres, presque bord à bord. Au-dessus d’un canapé, elles se passent de tableau.", "Two shapes cut like stones, almost edge to edge. Above a sofa, they need no painting."), ["salon", "entree"]),
];

export const ATELIER_PRODUCTS: Product[] = LIST.map((p) => ({ ...p, images: [...FRESH[p.slug]] }));

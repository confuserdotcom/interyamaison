// What the atelier makes to measure for one wall (CON-457): TV walls, room dividers, hallway sets, cladding,
// lit mirrors. The list follows the families the owner sent on 2026-12-25. No price is known yet, so every
// size is at 0 DH: the site shows them "on quote" (onQuote, ./catalog) until the owner types a price in the
// admin. Names, sizes and choices are TEST DATA like the rest of the seed.

import type { OptionGroup, Product, T, Variant } from "./catalog";
import { START, type Wall, choose, studioAddress } from "@/lib/boiserie";
import { FRESH } from "./fresh";

const size = (id: string, fr: string, en = fr): Variant => ({ id, label: { fr, en }, price: 0, dims: { fr, en } });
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
    slug: "bardage-mural", config: made({ work: "mur", panel: "clad", wood: "walnut", width: 400, light: ["top"] }), category: "bois", name: "Cèdre", kind: say("Bardage mural PVC ou bois", "Wall cladding, PVC or wood"),
    variants: [size("m10", "Mur jusqu’à 10 m²", "Wall up to 10 m²"), size("m20", "Mur jusqu’à 20 m²", "Wall up to 20 m²")],
    options: [{ id: "matter", label: say("Matière", "Material"), looks: false, values: [value("pvc", "PVC", "PVC"), value("wood", "Bois", "Wood")] }, wood("walnut", "oak", "grey", "black")],
    description: say("Des lames rainurées qui couvrent un mur entier, du sol au plafond. En PVC pour les pièces humides et les passages, en bois pour le salon et la chambre.", "Grooved boards that cover a whole wall, floor to ceiling. In PVC for damp rooms and busy passages, in wood for the living room and bedroom."),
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
    variants: [wide(120), wide(140), wide(180)], options: [wood("oak", "walnut", "black"), light],
    description: say("Un pan de tasseaux, un grand miroir rond rétroéclairé et une console suspendue à deux tiroirs. Les clés, le courrier et un dernier regard avant de sortir.", "A run of slats, a large round backlit mirror and a floating console with two drawers. Keys, post and a last look before you leave."),
    materials: [say("Tasseaux ton bois", "Wood-tone slats"), say("Miroir rond rétroéclairé", "Round backlit mirror"), say("Console suspendue, deux tiroirs", "Floating console, two drawers"), FITTED], rooms: ["entree"], featured: true, fragile: true, ...time,
  },
  {
    slug: "entree-demi-lune", config: made({ work: "entree", wood: "walnut", mirror: "halfmoon" }), category: "bois", name: "Hilal", kind: say("Entrée avec miroir demi-lune", "Hallway set, half-moon mirror"),
    variants: [wide(120), wide(150), wide(180)], options: [wood("walnut", "oak", "black"), light],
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
    variants: [size("80x60", "80 × 60 cm"), size("100x70", "100 × 70 cm"), size("120x80", "120 × 80 cm")], options: [light],
    description: say("Le miroir de vasque le plus simple : un rectangle net, la lumière qui déborde des quatre côtés. À la largeur exacte de votre meuble.", "The simplest basin mirror: a clean rectangle with light spilling from all four sides. Cut to the exact width of your vanity."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain"], fragile: true, ...time,
  },
  {
    slug: "miroir-goutte-led", config: mirror("r=bath&s=drop&w=60&h=95&f=none&l=back"), category: "miroirs", name: "Goutte", kind: say("Miroir goutte rétroéclairé", "Drop-shaped backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [size("50x80", "50 × 80 cm"), size("60x95", "60 × 95 cm")], options: [light],
    description: say("Étroit en haut, large en bas, comme un galet dressé. La lumière chaude sort de derrière et pose le miroir au-dessus de la vasque.", "Narrow at the top, wide at the bottom, like a pebble stood on end. Warm light from behind sets the mirror above the basin."),
    materials: [say("Verre argenté 5 mm, bord poli", "5 mm silvered glass, polished edge"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain", "entree"], fragile: true, ...time,
  },
  {
    slug: "miroir-nuage-led", config: mirror("r=bath&s=cloud&w=120&h=80&f=none&l=back"), category: "miroirs", name: "Nuage", kind: say("Miroir nuage rétroéclairé", "Cloud-shaped backlit mirror"), collection: say("Salle de bain", "Bathroom"),
    variants: [size("90x60", "90 × 60 cm"), size("120x80", "120 × 80 cm")], options: [light],
    description: say("Une forme libre, en largeur, avec son halo de lumière. Au-dessus d’une vasque ou d’une double vasque.", "A free shape, wide, with its halo of light. Above one basin or two."),
    materials: [say("Verre argenté 5 mm, découpé à la forme", "5 mm silvered glass, cut to shape"), say("Ruban LED", "LED strip")], rooms: ["salle-de-bain"], fragile: true, ...time,
  },
  {
    slug: "miroir-salon-logo", config: mirror("r=salon&s=arch&w=80&h=180&f=none&l=back"), category: "miroirs", name: "Arcade", kind: say("Miroir de salon avec logo", "Salon mirror with your logo"), collection: say("Professionnels", "Trade"),
    variants: [size("70x160", "70 × 160 cm"), size("80x180", "80 × 180 cm")], options: [light],
    description: say("Une arche lumineuse par poste de coiffage, avec le nom de votre salon gravé dans le verre et éclairé. Un poste ou toute la rangée.", "A lit arch for each styling station, with your salon’s name etched in the glass and lit. One station or the whole row."),
    materials: [say("Verre argenté 5 mm", "5 mm silvered glass"), say("Logo gravé, éclairé par l’arrière", "Etched logo, lit from behind"), say("Ruban LED", "LED strip"), FITTED], rooms: ["salon-de-coiffure", "commerces"], fragile: true, ...time,
  },
];

export const ATELIER_PRODUCTS: Product[] = LIST.map((p) => ({ ...p, images: [...FRESH[p.slug]] }));

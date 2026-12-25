/**
 * The catalogue's pictures of December 2026 (CON-455), shipped with the site: the piece as it is sold in a
 * Moroccan home, then the same piece in the same room from the side, then close up. They open their product, before the atelier's own photos, which stay. The
 * stock stand-ins, and the renders of an empty wall with a sofa, no longer show. Nothing in the database changes:
 * the owner's list in the admin is as it was, and a photo added there shows after these.
 * How they were made: docs/shop-setup.md. Pure, so it is tested.
 */
import type { Img, Product } from "./catalog";

const pic = (name: string, w: 1120 | 920, fr: string, en: string, shows?: Img["shows"]): Img =>
  ({ src: `/catalog/pieces/${name}.jpg`, w, h: (w / 4) * 5, alt: { fr, en }, source: "ambiance", lead: true, ...(shows ? { shows } : {}) });

/** the piece whole, from the side (`-cote`) and close up (`-detail`): same piece, same room, same light */
const views = (name: string, w: 1120 | 920, front: [string, string], side: [string, string], detail: [string, string], shows?: Img["shows"]): [Img, ...Img[]] =>
  [pic(name, w, ...front, shows), pic(`${name}-cote`, 1120, ...side, shows), pic(`${name}-detail`, 1120, ...detail, shows)];

/** by product; `shows` only where the product has pictures of its other choices, which open instead when chosen */
export const FRESH: Readonly<Record<string, readonly [Img, ...Img[]]>> = {
  "miroir-organique-laiton": views("miroir-organique-laiton", 920, ["Miroir galet au fin cadre laiton, au-dessus d’une console en noyer dans une entrée", "Pebble mirror with a thin brass frame, above a walnut console in a hallway"],
    ["Le miroir galet vu de côté, son cadre laiton fin contre le mur", "The pebble mirror from the side, its slim brass frame against the wall"], ["Le cadre laiton de près, dans la courbe", "The brass frame up close, along the curve"], { finish: "brass" }),
  "miroir-rond-led": views("miroir-rond-led", 920, ["Miroir rond rétroéclairé, lumière chaude sur des carreaux crème, au-dessus d’une vasque blanche", "Round backlit mirror, warm light on cream tiles, above a white basin"],
    ["Le miroir rond vu de côté, la lumière chaude derrière le verre", "The round mirror from the side, warm light behind the glass"], ["Le bord du verre et la lumière sur les carreaux, de près", "The edge of the glass and the light on the tiles, up close"], { finish: "warm" }),
  "miroir-capsule-led": views("miroir-capsule-led", 920, ["Miroir capsule rétroéclairé sur un mur en tadelakt gris-vert", "Backlit capsule mirror on a grey-green tadelakt wall"],
    ["Le miroir capsule vu de côté, décollé du mur, au-dessus de la vasque en pierre", "The capsule mirror from the side, held off the wall, above the stone basin"], ["Le haut arrondi du miroir et son halo, de près", "The rounded top of the mirror and its glow, up close"]),
  "miroir-ondule-sur-pied": views("miroir-ondule-sur-pied", 920, ["Grand miroir ondulé posé au sol dans une chambre claire", "Tall wavy mirror standing on the floor of a bright bedroom"],
    ["Le miroir ondulé vu de côté, appuyé contre le mur", "The wavy mirror from the side, leaning on the wall"], ["L’angle du cadre noir posé sur les tomettes, de près", "The corner of the black frame on the terracotta tiles, up close"]),
  "neon-salam": views("neon-salam", 1120, ["Néon rose « salam » au-dessus d’un canapé, le soir", "Pink “salam” neon above a sofa, in the evening"],
    ["Le néon « salam » vu de côté, sa plaque transparente décollée du mur", "The “salam” neon from the side, its clear panel held off the wall"], ["Le tube rose et une entretoise, de près", "The pink tube and a wall spacer, up close"]),
  "neon-logo": views("neon-logo", 920, ["Enseigne néon « CAFÉ » blanc chaud derrière un comptoir", "Warm white “CAFÉ” neon sign behind a counter"],
    ["L’enseigne « CAFÉ » vue de côté, au-dessus de la machine à café", "The “CAFÉ” sign from the side, above the coffee machine"], ["Les lettres F et É allumées, de près", "The letters F and É lit, up close"]),
  "tasseaux-chene": views("tasseaux-chene", 1120, ["Mur en tasseaux de chêne derrière un canapé en lin", "Oak slat wall behind a linen sofa"],
    ["Le mur en tasseaux vu de côté, près du lampadaire", "The slat wall from the side, near the floor lamp"], ["Les tasseaux de chêne et leur fond noir, de près", "The oak slats and their black backing, up close"]),
  "claustra-moucharabieh": views("claustra-moucharabieh", 1120, ["Claustra en chêne découpé d’étoiles à huit branches, en séparation dans une entrée", "Oak screen cut with eight-pointed stars, dividing a hallway"],
    ["Le claustra vu de côté, l’épaisseur du panneau et les étoiles découpées", "The screen from the side, showing the panel’s thickness and the cut stars"], ["Les étoiles à huit branches et le fil du chêne, de près", "The eight-pointed stars and the oak grain, up close"]),
  "papier-peint-arches": views("papier-peint-arches", 1120, ["Papier peint à arches terre cuite dans une chambre", "Terracotta arch wallpaper in a bedroom"],
    ["Le mur d’arches terre cuite vu de côté, depuis la table de chevet", "The terracotta arch wall from the side, by the bedside table"], ["Les arches imprimées, de près", "The printed arches, up close"]),
  "papier-peint-zellige": views("papier-peint-zellige", 1120, ["Papier peint vert à étoiles crème dans une entrée", "Green wallpaper with cream stars in a hallway"],
    ["Le mur vert à étoiles vu de côté, dans l’entrée", "The green star wall from the side, in the hallway"], ["Les étoiles crème sur fond vert, de près", "The cream stars on green, up close"]),
  "tableau-pivoine": [
    ...views("tableau-pivoine", 1120, ["La pivoine blanche et or accrochée au-dessus d’un salon marocain", "The white and gold peony hung above a Moroccan sofa"],
    ["La pivoine blanche et or vue de côté, la tranche de la toile", "The white and gold peony from the side, showing the canvas edge"], ["Les feuilles dorées et le bord de la toile, de près", "The golden leaves and the canvas edge, up close"]),
    pic("tableau-fleurs-or", 1120, "Les fleurs blanches et or dans leur cadre doré, dans un salon", "The white and gold flowers in their gold frame, in a living room"),
  ],
  "tableau-arbre-or": views("tableau-arbre-or", 1120, ["L’arbre aux feuilles dorées au-dessus d’une table à manger", "The tree with golden leaves above a dining table"],
    ["L’arbre aux feuilles dorées vu de côté, la tranche de la toile", "The tree with golden leaves from the side, showing the canvas edge"], ["Les feuilles dorées et le bord de la toile, de près", "The golden leaves and the canvas edge, up close"]),
  "tableau-medina": views("tableau-medina", 1120, ["La porte de médina accrochée dans un couloir", "The medina gate hung in a corridor"],
    ["La porte de médina vue de côté, la tranche de la toile", "The medina gate from the side, showing the canvas edge"], ["La foule peinte et l’angle de la toile, de près", "The painted crowd and the canvas corner, up close"]),
  "tableau-votre-photo": [
    ...views("tableau-votre-photo", 1120, ["Un abstrait bleu et or imprimé sur toile, au-dessus d’un lit", "A blue and gold abstract printed on canvas, above a bed"],
    ["L’abstrait bleu et or vu de côté, dans son cadre doré", "The blue and gold abstract from the side, in its gold frame"], ["L’angle du cadre doré et la toile, de près", "The corner of the gold frame and the canvas, up close"]),
    pic("tableau-voilier", 1120, "Un voilier au coucher du soleil sur toile, au-dessus d’un bureau", "A sailing boat at sunset on canvas, above a desk"),
  ],
  "coin-priere-cnc": views("coin-priere-cnc", 1120, ["L’organiseur de coin prière en bois ajouré, dans un salon", "The prayer-corner organiser in pierced wood, in a living room"],
    ["L’organiseur de coin prière vu de plus près, ses côtés ajourés", "The prayer-corner organiser from nearer, with its pierced sides"], ["La rosace découpée dans le bois, de près", "The rosette cut in the wood, up close"]),
};

/** what no longer shows: the stock stand-ins, and the three mirrors' stored renders of a room */
const RETIRED = /^\/catalog\/(neon|bois|pp)-standin-\d\.jpg$|\/products\/(miroir-organique-laiton|miroir-rond-led|miroir-capsule-led)\/room-[0-9a-f]{12}\.jpg$/;
/** a photo of another piece, on the product it was lent to */
const LENT: Readonly<Record<string, string>> = { "claustra-moucharabieh": "/photos/cnc-coin-priere.jpg" };

export const retired = (slug: string, i: Pick<Img, "src" | "source">) => (i.source !== "ambiance" && RETIRED.test(i.src)) || LENT[slug] === i.src;

/** the product with its new pictures first and the retired ones gone; any other product as it is */
export function freshPictures(p: Product): Product {
  const add = Object.hasOwn(FRESH, p.slug) ? FRESH[p.slug] : null;
  if (!add) return p;
  const own = new Set(add.map((i) => i.src));
  return { ...p, images: [...add, ...p.images.filter((i) => !own.has(i.src) && !retired(p.slug, i))] };
}

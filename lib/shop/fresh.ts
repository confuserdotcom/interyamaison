/**
 * The catalogue's pictures of December 2026 (CON-455): one or two per product, shipped with the site, the piece
 * as it is sold in a Moroccan home. They open their product, before the atelier's own photos, which stay. The
 * stock stand-ins, and the renders of an empty wall with a sofa, no longer show. Nothing in the database changes:
 * the owner's list in the admin is as it was, and a photo added there shows after these.
 * How they were made: docs/shop-setup.md. Pure, so it is tested.
 */
import type { Img, Product } from "./catalog";

const pic = (name: string, w: 1120 | 920, fr: string, en: string, shows?: Img["shows"]): Img =>
  ({ src: `/catalog/pieces/${name}.jpg`, w, h: (w / 4) * 5, alt: { fr, en }, source: "ambiance", lead: true, ...(shows ? { shows } : {}) });

/** by product; `shows` only where the product has pictures of its other choices, which open instead when chosen */
export const FRESH: Readonly<Record<string, readonly [Img, ...Img[]]>> = {
  "miroir-organique-laiton": [pic("miroir-organique-laiton", 920, "Miroir galet au fin cadre laiton, au-dessus d’une console en noyer dans une entrée", "Pebble mirror with a thin brass frame, above a walnut console in a hallway", { finish: "brass" })],
  "miroir-rond-led": [pic("miroir-rond-led", 920, "Miroir rond rétroéclairé, lumière chaude sur des carreaux crème, au-dessus d’une vasque blanche", "Round backlit mirror, warm light on cream tiles, above a white basin", { finish: "warm" })],
  "miroir-capsule-led": [pic("miroir-capsule-led", 920, "Miroir capsule rétroéclairé sur un mur en tadelakt gris-vert", "Backlit capsule mirror on a grey-green tadelakt wall")],
  "miroir-ondule-sur-pied": [pic("miroir-ondule-sur-pied", 920, "Grand miroir ondulé posé au sol dans une chambre claire", "Tall wavy mirror standing on the floor of a bright bedroom")],
  "neon-salam": [pic("neon-salam", 1120, "Néon rose « salam » au-dessus d’un canapé, le soir", "Pink “salam” neon above a sofa, in the evening")],
  "neon-logo": [pic("neon-logo", 920, "Enseigne néon « CAFÉ » blanc chaud derrière un comptoir", "Warm white “CAFÉ” neon sign behind a counter")],
  "tasseaux-chene": [pic("tasseaux-chene", 1120, "Mur en tasseaux de chêne derrière un canapé en lin", "Oak slat wall behind a linen sofa")],
  "claustra-moucharabieh": [pic("claustra-moucharabieh", 1120, "Claustra en chêne découpé d’étoiles à huit branches, en séparation dans une entrée", "Oak screen cut with eight-pointed stars, dividing a hallway")],
  "papier-peint-arches": [pic("papier-peint-arches", 1120, "Papier peint à arches terre cuite dans une chambre", "Terracotta arch wallpaper in a bedroom")],
  "papier-peint-zellige": [pic("papier-peint-zellige", 1120, "Papier peint vert à étoiles crème dans une entrée", "Green wallpaper with cream stars in a hallway")],
  "tableau-pivoine": [
    pic("tableau-pivoine", 1120, "La pivoine blanche et or accrochée au-dessus d’un salon marocain", "The white and gold peony hung above a Moroccan sofa"),
    pic("tableau-fleurs-or", 1120, "Les fleurs blanches et or dans leur cadre doré, dans un salon", "The white and gold flowers in their gold frame, in a living room"),
  ],
  "tableau-arbre-or": [pic("tableau-arbre-or", 1120, "L’arbre aux feuilles dorées au-dessus d’une table à manger", "The tree with golden leaves above a dining table")],
  "tableau-medina": [pic("tableau-medina", 1120, "La porte de médina accrochée dans un couloir", "The medina gate hung in a corridor")],
  "tableau-votre-photo": [
    pic("tableau-votre-photo", 1120, "Un abstrait bleu et or imprimé sur toile, au-dessus d’un lit", "A blue and gold abstract printed on canvas, above a bed"),
    pic("tableau-voilier", 1120, "Un voilier au coucher du soleil sur toile, au-dessus d’un bureau", "A sailing boat at sunset on canvas, above a desk"),
  ],
  "coin-priere-cnc": [pic("coin-priere-cnc", 1120, "L’organiseur de coin prière en bois ajouré, dans un salon", "The prayer-corner organiser in pierced wood, in a living room")],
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

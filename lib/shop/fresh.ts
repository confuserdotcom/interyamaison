/**
 * The catalogue's pictures of December 2026 (CON-455, CON-456), shipped with the site: each piece as it is
 * sold, in a Moroccan home, whole, then from the side, then close up, and the same three for every colour the
 * product offers: same room, same piece, only the colour changes. The atelier's own photo of that piece comes
 * last, on the colour it shows. Nothing else is listed: no stock stand-in, no older render, no photo of another piece.
 *
 * The test catalogue shows this list as it is (seed.ts). The live database holds its own copy, written once by
 * scripts/catalogue/pieces-sql.mjs, and decides: what the owner adds, moves or removes in the admin is what shows.
 * How they were made: docs/shop-setup.md. Pure, so it is tested.
 */
import { PHOTOS, type Photo } from "@/lib/photos";
import type { Img } from "./catalog";

type Words = [fr: string, en: string];
/** the texts of the three views */
type Texts = { whole: Words; side: Words; close: Words };

/** the first pictures were saved a little smaller than the ones that followed */
const SMALL = new Set(["miroir-rond-led-warm", "miroir-capsule-led", "miroir-ondule-sur-pied-black", "neon-logo-warm"]);

/**
 * An ambiance picture says so in its text, or the admin refuses to save its product (images.ts). Its shot lets
 * a phone fetch the same view of the other colours ahead (Gallery.tsx) and the admin see what is covered; an
 * ambiance shot has its own place, so it never replaces the atelier's own (slotOf).
 */
const pic = (name: string, shot: "packshot" | "angle" | "macro", [fr, en]: Words, finish?: string): Img => {
  const w = SMALL.has(name) ? 920 : 1120;
  return { src: `/catalog/pieces/${name}.jpg`, w, h: (w / 4) * 5, alt: { fr: `${fr} (image d’ambiance)`, en: `${en} (ambiance picture)` }, shot, source: "ambiance", ...(finish ? { shows: { finish } } : {}) };
};
const three = (name: string, t: Texts, finish?: string): Img[] => [pic(name, "packshot", t.whole, finish), pic(`${name}-cote`, "angle", t.side, finish), pic(`${name}-detail`, "macro", t.close, finish)];
const own = (p: Photo, finish?: string): Img => ({ src: p.src, w: p.w, h: p.h, alt: p.alt, ...(finish ? { shows: { finish } } : {}) });
/** a product with colours: its three views in each, in the order the product lists them */
const colours = <C extends string>(slug: string, names: Record<C, Words>, texts: (c: Words) => Texts): Img[] =>
  (Object.entries(names) as [C, Words][]).flatMap(([id, c]) => three(`${slug}-${id}`, texts(c), id));

const FRAME: Record<string, Words> = { brass: ["en laiton brossé", "brushed brass"], oak: ["en chêne clair", "light oak"], walnut: ["en noyer", "walnut"], black: ["noir mat", "matt black"] };
const NEON: Record<string, Words> = { warm: ["blanc chaud", "warm white"], pink: ["rose", "pink"], blue: ["bleu glacier", "ice blue"], rgb: ["multicolore", "colour-changing"] };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const FRESH: Readonly<Record<string, readonly Img[]>> = {
  "miroir-organique-laiton": [...colours("miroir-organique-laiton", FRAME, ([fr, en]) => ({
    whole: [`Miroir galet au fin cadre ${fr}, au-dessus d’une console en noyer dans une entrée`, `Pebble mirror with a thin ${en} frame, above a walnut console in a hallway`],
    side: [`Le miroir galet vu de côté, son fin cadre ${fr} contre le mur`, `The pebble mirror from the side, its slim ${en} frame against the wall`],
    close: [`Le cadre ${fr} de près, dans la courbe`, `The ${en} frame up close, along the curve`],
  })), own(PHOTOS.organicBrass, "brass")],
  "miroir-rond-led": [...colours("miroir-rond-led", { warm: ["chaude", "warm"], neutral: ["neutre", "neutral white"] }, ([fr, en]) => ({
    whole: [`Miroir rond rétroéclairé, lumière ${fr} sur des carreaux crème, au-dessus d’une vasque blanche`, `Round backlit mirror, ${en} light on cream tiles, above a white basin`],
    side: [`Le miroir rond vu de côté, la lumière ${fr} derrière le verre`, `The round mirror from the side, ${en} light behind the glass`],
    close: [`Le bord du verre et la lumière ${fr} sur les carreaux, de près`, `The edge of the glass and the ${en} light on the tiles, up close`],
  })), own(PHOTOS.bathRound, "warm")],
  "miroir-capsule-led": [...three("miroir-capsule-led", {
    whole: ["Miroir capsule rétroéclairé sur un mur en tadelakt gris-vert", "Backlit capsule mirror on a grey-green tadelakt wall"],
    side: ["Le miroir capsule vu de côté, décollé du mur, au-dessus de la vasque en pierre", "The capsule mirror from the side, held off the wall, above the stone basin"],
    close: ["Le haut arrondi du miroir et son halo, de près", "The rounded top of the mirror and its glow, up close"],
  }), own(PHOTOS.bathCapsule)],
  "miroir-ondule-sur-pied": [...colours("miroir-ondule-sur-pied", FRAME, ([fr, en]) => ({
    whole: [`Grand miroir ondulé au cadre ${fr}, posé au sol dans une chambre claire`, `Tall wavy mirror with a ${en} frame, standing on the floor of a bright bedroom`],
    side: [`Le miroir ondulé vu de côté, son cadre ${fr} appuyé contre le mur`, `The wavy mirror from the side, its ${en} frame leaning on the wall`],
    close: [`L’angle du cadre ${fr} posé sur les tomettes, de près`, `The corner of the ${en} frame on the terracotta tiles, up close`],
  })), own(PHOTOS.wavyStanding, "black")],
  "neon-salam": colours("neon-salam", NEON, ([fr, en]) => ({
    whole: [`Néon ${fr} « salam » au-dessus d’un canapé, le soir`, `${cap(en)} “salam” neon above a sofa, in the evening`],
    side: [`Le néon « salam » ${fr} vu de côté, sa plaque transparente décollée du mur`, `The ${en} “salam” neon from the side, its clear panel held off the wall`],
    close: [`Le tube ${fr} et une entretoise, de près`, `The ${en} tube and a wall spacer, up close`],
  })),
  "neon-logo": colours("neon-logo", NEON, ([fr, en]) => ({
    whole: [`Enseigne au néon « CAFÉ », tube ${fr}, derrière un comptoir`, `${cap(en)} “CAFÉ” neon sign behind a counter`],
    side: [`L’enseigne « CAFÉ », tube ${fr}, vue de côté au-dessus de la machine à café`, `The ${en} “CAFÉ” sign from the side, above the coffee machine`],
    close: [`Les lettres F et É allumées, tube ${fr}, de près`, `The letters F and É lit in ${en}, up close`],
  })),
  "tasseaux-chene": colours("tasseaux-chene", { oak: ["en chêne", "oak"], walnut: ["en noyer", "walnut"], black: ["noirs", "black"] }, ([fr, en]) => ({
    whole: [`Mur de tasseaux ${fr} derrière un canapé en lin`, `Wall of ${en} slats behind a linen sofa`],
    side: [`Le mur de tasseaux ${fr} vu de côté, près du lampadaire`, `The ${en} slat wall from the side, near the floor lamp`],
    close: [`Les tasseaux ${fr} et leur fond noir, de près`, `The ${en} slats and their black backing, up close`],
  })),
  "claustra-moucharabieh": colours("claustra-moucharabieh", { oak: ["en chêne", "oak"], white: ["blanc", "white"], black: ["noir", "black"] }, ([fr, en]) => ({
    whole: [`Claustra ${fr} découpé d’étoiles à huit branches, en séparation dans une entrée`, `${cap(en)} screen cut with eight-pointed stars, dividing a hallway`],
    side: [`Le claustra ${fr} vu de côté, l’épaisseur du panneau et les étoiles découpées`, `The ${en} screen from the side, showing the panel’s thickness and the cut stars`],
    close: [`Les étoiles à huit branches du claustra ${fr}, de près`, `The eight-pointed stars of the ${en} screen, up close`],
  })),
  "papier-peint-arches": colours("papier-peint-arches", { terracotta: ["terre cuite", "terracotta"], sage: ["vert sauge", "sage green"], sand: ["sable", "sand"] }, ([fr, en]) => ({
    whole: [`Papier peint à arches ${fr} dans une chambre`, `${cap(en)} arch wallpaper in a bedroom`],
    side: [`Le mur d’arches ${fr} vu de côté, depuis la table de chevet`, `The ${en} arch wall from the side, by the bedside table`],
    close: [`Les arches ${fr} imprimées, de près`, `The printed ${en} arches, up close`],
  })),
  "papier-peint-zellige": colours("papier-peint-zellige", { green: ["vert", "green"], blue: ["bleu de Fès", "Fez blue"] }, ([fr, en]) => ({
    whole: [`Papier peint ${fr} à étoiles crème dans une entrée`, `${cap(en)} wallpaper with cream stars in a hallway`],
    side: [`Le mur ${fr} à étoiles vu de côté, dans l’entrée`, `The ${en} star wall from the side, in the hallway`],
    close: [`Les étoiles crème sur fond ${fr}, de près`, `The cream stars on ${en}, up close`],
  })),
  "tableau-pivoine": [...three("tableau-pivoine", {
    whole: ["La pivoine blanche et or accrochée au-dessus d’un salon marocain", "The white and gold peony hung above a Moroccan sofa"],
    side: ["La pivoine blanche et or vue de côté, la tranche de la toile", "The white and gold peony from the side, showing the canvas edge"],
    close: ["Les feuilles dorées et le bord de la toile, de près", "The golden leaves and the canvas edge, up close"],
  }), own(PHOTOS.artPeony)],
  "tableau-arbre-or": [...three("tableau-arbre-or", {
    whole: ["L’arbre aux feuilles dorées au-dessus d’une table à manger", "The tree with golden leaves above a dining table"],
    side: ["L’arbre aux feuilles dorées vu de côté, la tranche de la toile", "The tree with golden leaves from the side, showing the canvas edge"],
    close: ["Les feuilles dorées et le bord de la toile, de près", "The golden leaves and the canvas edge, up close"],
  }), own(PHOTOS.artTree)],
  "tableau-medina": [...three("tableau-medina", {
    whole: ["La porte de médina accrochée dans un couloir", "The medina gate hung in a corridor"],
    side: ["La porte de médina vue de côté, la tranche de la toile", "The medina gate from the side, showing the canvas edge"],
    close: ["La foule peinte et l’angle de la toile, de près", "The painted crowd and the canvas corner, up close"],
  }), own(PHOTOS.artMedina)],
  "tableau-votre-photo": [...three("tableau-votre-photo", {
    whole: ["Un abstrait bleu et or imprimé sur toile, au-dessus d’un lit", "A blue and gold abstract printed on canvas, above a bed"],
    side: ["L’abstrait bleu et or vu de côté, dans son cadre doré", "The blue and gold abstract from the side, in its gold frame"],
    close: ["L’angle du cadre doré et la toile, de près", "The corner of the gold frame and the canvas, up close"],
  }), own(PHOTOS.artBlue)],
  "coin-priere-cnc": [...colours("coin-priere-cnc", { oak: ["en bois naturel", "natural wood"], white: ["blanc", "white"] }, ([fr, en]) => ({
    whole: [`L’organiseur de coin prière ${fr}, ajouré, dans un salon`, `The pierced ${en} prayer-corner organiser, in a living room`],
    side: [`L’organiseur de coin prière ${fr} vu de plus près, ses côtés ajourés`, `The ${en} prayer-corner organiser from nearer, with its pierced sides`],
    close: [`La rosace découpée dans l’organiseur ${fr}, de près`, `The rosette cut in the ${en} organiser, up close`],
  })), own(PHOTOS.prayerCorner, "oak")],
};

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
 * the gallery keep the same view across colours (Gallery.tsx) and the admin see what is covered; an
 * ambiance shot has its own place, so it never replaces the atelier's own (slotOf).
 */
type Shot = "packshot" | "angle" | "macro" | "profile" | "room";
const pic = (name: string, shot: Shot, [fr, en]: Words, finish?: string): Img => {
  const w = SMALL.has(name) ? 920 : 1120;
  return { src: `/catalog/pieces/${name}.jpg`, w, h: (w / 4) * 5, alt: { fr: `${fr} (image d’ambiance)`, en: `${en} (ambiance picture)` }, shot, source: "ambiance", ...(finish ? { shows: { finish } } : {}) };
};
const three = (name: string, t: Texts, finish?: string): Img[] => [pic(name, "packshot", t.whole, finish), pic(`${name}-cote`, "angle", t.side, finish), pic(`${name}-detail`, "macro", t.close, finish)];
// Each visible combination has five shots in the same order so a change keeps the current view.
// Keep the wood before the panel or light in the filename, including when the wood is unchanged.
const labels: Record<string, Words> = {
  oak: ["chêne", "oak"], walnut: ["noyer", "walnut"], black: ["bois noir", "black wood"], grey: ["bois gris", "grey wood"],
  white: ["effet marbre blanc", "white marble look"], dark: ["effet marbre noir", "black marble look"], plain: ["panneau bois", "wood panel"],
  warm: ["blanc chaud", "warm white"], neutral: ["blanc neutre", "neutral white"],
};
function atelier(name: string, kind: Words, options: Record<string, string[]>, t: Texts & { close2: Words; evening: Words }): Img[] {
  let choices: Record<string, string>[] = [{}];
  for (const [key, values] of Object.entries(options)) {
    choices = choices.flatMap((choice) => values.map((value) => ({ ...choice, [key]: value })));
  }
  const [opening, ...others] = choices;
  const views = [["", "packshot", t.whole], ["-cote", "angle", t.side], ["-detail", "macro", t.close], ["-detail2", "profile", t.close2], ["-soir", "room", t.evening]] as const;
  const angle: Record<string, Words> = {
    angle: ["vue de côté", "side view"], macro: ["détail", "close-up"],
    profile: ["second détail", "second close-up"], room: ["vue du soir", "evening view"],
  };
  return [
    ...views.map(([v, shot, words]) => ({ ...pic(name + v, shot, [...words]), shows: opening })),
    ...others.flatMap((shows) => {
      const ids = Object.values(shows);
      const stem = [name, ...ids].join("-");
      return views.map(([v, shot]) => {
        const parts = [kind, ...ids.map((id) => labels[id])];
        if (shot !== "packshot") parts.push(angle[shot]);
        const text = (lang: 0 | 1) => parts.map((part) => part[lang]).join(", ");
        return { ...pic(stem + v, shot, [text(0), text(1)]), shows };
      });
    }),
  ];
}
/**
 * A piece of 2026-12-30 (CON-167): its three views in the colour it opens in, then the whole of it in each other
 * colour. A picture names its colour, so none is ever shown as another one.
 */
const piece = (slug: string, t: Texts, colours?: { key: string; first: string; others: Record<string, Words> }): Img[] => {
  const shows = colours && { [colours.key]: colours.first };
  return [
    ...three(slug, t).map((i) => ({ ...i, ...(shows ? { shows } : {}) })),
    ...Object.entries(colours?.others ?? {}).map(([id, [fr, en]]) => ({ ...pic(`${slug}-${id}`, "packshot", [`${t.whole[0]}, ${fr}`, `${t.whole[1]}, ${en}`]), shows: { [colours!.key]: id } })),
  ];
};
const EDGES = { key: "strip", first: "brass", others: { silver: ["contour argenté", "silver edge"], black: ["contour noir mat", "matt black edge"] } as Record<string, Words> };
const DECORS = { key: "colour", first: "sonoma", others: { barreau: ["bois foncé", "dark wood"], white: ["blanc", "white"], black: ["noir", "black"] } as Record<string, Words> };
const LIGHTS = { key: "light", first: "warm", others: { neutral: ["lumière blanc neutre", "neutral white light"] } as Record<string, Words> };
/** several mirrors sold together: the three views, the set in a second home, then its other edges or light, and its LED on where that is an extra */
const mirrorSet = (slug: string, t: Texts, second: Words, colours: typeof EDGES): Img[] => {
  const views = piece(slug, t, colours), shows = { [colours.key]: colours.first };
  return [
    ...views.slice(0, 3), { ...pic(`${slug}-piece`, "room", second), shows }, ...views.slice(3),
    ...(colours.key === "strip" ? [{ ...pic(`${slug}-led`, "packshot", [`${t.whole[0]}, LED allumées`, `${t.whole[1]}, LEDs on`]), shows: { ...shows, led: "yes" } }] : []),
  ];
};
/** a mirror of 2026-12-30: the whole piece, a snapshot in an ordinary home or salon, the close-up, then its other colours or light */
const single = (slug: string, whole: Words, snap: Words, close: Words, colours?: typeof EDGES): Img[] => {
  const [front, , detail, ...others] = piece(slug, { whole, side: whole, close }, colours);
  return [front, { ...pic(`${slug}-photo`, "room", snap), ...(front.shows ? { shows: front.shows } : {}) }, detail, ...others];
};
/** the same picture for each size sold with its light */
const litSizes = (slug: string, [fr, en]: Words, sizes: string[], shows: Record<string, string> = {}): Img[] => sizes.map((s) => ({ ...pic(`${slug}-led`, "packshot", [`${fr}, LED allumées`, `${en}, LEDs on`]), shows: { ...shows, size: `${s}-led` } }));
const FABRICS = { key: "fabric", first: "cream", others: { rose: ["tissu rose", "pink fabric"], black: ["tissu noir", "black fabric"], brown: ["tissu marron", "brown fabric"], white: ["tissu blanc", "white fabric"] } as Record<string, Words> };
const boucle = (slug: string, whole: Words, snap: Words, close: Words): Img[] => [...single(slug, whole, snap, close, FABRICS), ...litSizes(slug, whole, ["60x160", "80x180"], { fabric: "cream" })];
const own = (p: Photo, finish?: string): Img => ({ src: p.src, w: p.w, h: p.h, alt: p.alt, ...(finish ? { shows: { finish } } : {}) });
/** a product with colours: its three views in each, in the order the product lists them */
const colours = <C extends string>(slug: string, names: Record<C, Words>, texts: (c: Words) => Texts): Img[] =>
  (Object.entries(names) as [C, Words][]).flatMap(([id, c]) => three(`${slug}-${id}`, texts(c), id));

const FRAME: Record<string, Words> = { brass: ["doré", "gold"], silver: ["argenté", "silver"], black: ["noir", "black"] };
const NEON: Record<string, Words> = { warm: ["blanc chaud", "warm white"], pink: ["rose", "pink"], blue: ["bleu glacier", "ice blue"], rgb: ["multicolore", "colour-changing"] };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const FRESH: Readonly<Record<string, readonly Img[]>> = {
  "miroir-organique-laiton": [...colours("miroir-organique-laiton", FRAME, ([fr, en]) => ({
    whole: [`Miroir galet au fin cadre ${fr}, au-dessus d’une console en noyer dans une entrée`, `Pebble mirror with a thin ${en} frame, above a walnut console in a hallway`],
    side: [`Le miroir galet vu de côté, son fin cadre ${fr} contre le mur`, `The pebble mirror from the side, its slim ${en} frame against the wall`],
    close: [`Le cadre ${fr} de près, dans la courbe`, `The ${en} frame up close, along the curve`],
  }))],
  "miroir-rond-led": [...colours("miroir-rond-led", { warm: ["chaude", "warm"], neutral: ["neutre", "neutral white"] }, ([fr, en]) => ({
    whole: [`Miroir rond rétroéclairé, lumière ${fr} sur des carreaux crème, au-dessus d’une vasque blanche`, `Round backlit mirror, ${en} light on cream tiles, above a white basin`],
    side: [`Le miroir rond vu de côté, la lumière ${fr} derrière le verre`, `The round mirror from the side, ${en} light behind the glass`],
    close: [`Le bord du verre et la lumière ${fr} sur les carreaux, de près`, `The edge of the glass and the ${en} light on the tiles, up close`],
  }))],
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
  "mur-tv-niche": atelier("mur-tv-niche", ["Mur TV à niches éclairées", "TV wall with lit niches"], {wood: ["walnut", "oak", "grey", "black"], panel: ["white", "dark", "plain"]}, {
    whole: ["Mur TV en noyer : panneau effet marbre éclairé, niches et meuble suspendu blanc", "Walnut TV wall: lit marble-look panel, niches and white floating cabinet"],
    side: ["Le mur TV vu de côté, le panneau effet marbre décollé du mur", "The TV wall from the side, its marble-look panel held off the wall"],
    close: ["Les niches en noyer éclairées et le bord du panneau, de près", "The lit walnut niches and the edge of the panel, up close"],
    close2: ["Les tasseaux de noyer et le bout du meuble suspendu, de près", "The walnut slats and the end of the floating cabinet, up close"],
    evening: ["Le même mur TV le soir, éclairé par ses seules lumières", "The same TV wall in the evening, lit by its own lights only"],
  }),
  "mur-tv-tasseaux": atelier("mur-tv-tasseaux", ["Mur TV à tasseaux", "Slatted TV wall"], {wood: ["oak", "walnut", "grey", "black"], panel: ["white", "dark", "plain"]}, {
    whole: ["Mur TV : deux pans de tasseaux de chêne, un fond effet marbre et un meuble noir brillant", "TV wall: two runs of oak slats, a marble-look back and a gloss black cabinet"],
    side: ["Le mur TV vu de côté, l’épaisseur des tasseaux et du meuble suspendu", "The TV wall from the side, showing the depth of the slats and cabinet"],
    close: ["La rencontre des tasseaux de chêne et du fond effet marbre, de près", "Where the oak slats meet the marble-look back, up close"],
    close2: ["L’angle du meuble noir brillant devant les tasseaux, de près", "The corner of the gloss black cabinet in front of the slats, up close"],
    evening: ["Le même mur TV le soir, éclairé d’en haut", "The same TV wall in the evening, lit from above"],
  }),
  "bardage-mural": atelier("bardage-mural", ["Bardage mural PVC ou bois", "Wall cladding, PVC or wood"], {wood: ["walnut", "oak", "grey", "black"]}, {
    whole: ["Mur entier en bardage rainuré ton noyer derrière un canapé en lin", "Whole wall in walnut-tone grooved cladding behind a linen sofa"],
    side: ["Le bardage ton noyer vu de côté, ses rainures en relief", "The walnut-tone cladding from the side, its grooves in relief"],
    close: ["Les rainures et le veinage ton noyer, de près", "The grooves and the walnut-tone grain, up close"],
    close2: ["Le bas du bardage au ras de la plinthe et du carrelage", "The foot of the cladding against the skirting and floor tiles"],
    evening: ["Le même mur en bardage le soir, sous une lumière rasante", "The same clad wall in the evening, under a grazing light"],
  }),
  "separation-niches": atelier("separation-niches", ["Séparation à niches", "Room divider with niches"], {wood: ["oak", "walnut", "black"]}, {
    whole: ["Séparation en lames de chêne avec quatre niches, entre l’entrée et le salon", "Oak slat divider with four niches, between the hallway and the living room"],
    side: ["La séparation vue de côté, la profondeur des lames et des niches", "The divider from the side, showing the depth of the slats and niches"],
    close: ["Une niche en chêne prise entre les lames, de près", "An oak niche set between the slats, up close"],
    close2: ["Le pied des lames de chêne sur leur socle, de près", "The foot of the oak slats on their base, up close"],
    evening: ["La même séparation le soir, la lumière du salon entre les lames", "The same divider in the evening, light from the living room between the slats"],
  }),
  "separation-ajouree": atelier("separation-ajouree", ["Séparation à étagères", "Open-shelf room divider"], {wood: ["walnut", "oak", "black"]}, {
    whole: ["Séparation ouverte en noyer, cinq casiers décalés entre deux montants", "Open walnut divider, five staggered boxes between two posts"],
    side: ["La séparation ouverte vue de côté, la profondeur des casiers", "The open divider from the side, showing the depth of its boxes"],
    close: ["Un casier en noyer et son angle assemblé, de près", "A walnut box and its joined corner, up close"],
    close2: ["Le casier du haut et le montant qui rejoint le plafond", "The top box and the post meeting the ceiling"],
    evening: ["La même séparation le soir, une lampe allumée derrière", "The same divider in the evening, a lamp lit behind it"],
  }),
  "entree-lune": atelier("entree-lune", ["Entrée avec miroir rond", "Hallway set, round mirror"], {wood: ["oak", "walnut", "black"], light: ["warm", "neutral"]}, {
    whole: ["Entrée en chêne : tasseaux, miroir rond rétroéclairé et console suspendue", "Oak hallway set: slats, round backlit mirror and floating console"],
    side: ["L’entrée vue de côté, le miroir décollé du mur", "The hallway set from the side, the mirror held off the wall"],
    close: ["Le bord lumineux du miroir sur les tasseaux de chêne, de près", "The glowing edge of the mirror on the oak slats, up close"],
    close2: ["La console suspendue, son plateau en chêne et ses tiroirs sans poignée, de près", "The floating console, its oak top and handleless drawers, up close"],
    evening: ["La même entrée le soir, éclairée par le miroir seul", "The same hallway in the evening, lit by the mirror alone"],
  }),
  "entree-demi-lune": atelier("entree-demi-lune", ["Entrée avec miroir demi-lune", "Hallway set, half-moon mirror"], {wood: ["walnut", "oak", "black"], light: ["warm", "neutral"]}, {
    whole: ["Entrée en noyer : miroir demi-lune rétroéclairé contre les tasseaux et console suspendue", "Walnut hallway set: half-moon backlit mirror against the slats and floating console"],
    side: ["L’entrée au miroir demi-lune vue de côté", "The half-moon hallway set from the side"],
    close: ["Le miroir demi-lune contre les tasseaux de noyer, de près", "The half-moon mirror against the walnut slats, up close"],
    close2: ["Le bout de la console suspendue, de près", "The end of the floating console, up close"],
    evening: ["La même entrée le soir, miroir et console éclairés", "The same hallway in the evening, mirror and console lit"],
  }),
  "miroir-hollywood": atelier("miroir-hollywood", ["Miroir Hollywood à ampoules", "Hollywood mirror with bulbs"], {light: ["warm", "neutral"]}, {
    whole: ["Miroir Hollywood à cadre blanc et ampoules allumées, au-dessus d’une coiffeuse", "Hollywood mirror with a white frame and lit bulbs, above a dressing table"],
    side: ["Le miroir à ampoules vu de côté, son cadre fin", "The bulb mirror from the side, showing its slim frame"],
    close: ["Trois ampoules à l’angle du cadre, de près", "Three bulbs at the corner of the frame, up close"],
    close2: ["Le bas du cadre blanc au-dessus de la coiffeuse, de près", "The bottom of the white frame above the dressing table, up close"],
    evening: ["Le même miroir le soir, éclairé par ses ampoules seules", "The same mirror in the evening, lit by its bulbs alone"],
  }),
  "miroir-rectangle-led": atelier("miroir-rectangle-led", ["Miroir rectangulaire rétroéclairé", "Rectangular backlit mirror"], {light: ["warm", "neutral"]}, {
    whole: ["Miroir rectangulaire rétroéclairé au-dessus d’une vasque", "Rectangular backlit mirror above a basin"],
    side: ["Le miroir rectangulaire vu de côté, décollé du mur", "The rectangular mirror from the side, held off the wall"],
    close: ["L’angle du miroir et sa lumière, de près", "The corner of the mirror and its light, up close"],
    close2: ["Le bas du miroir au-dessus du robinet, de près", "The bottom of the mirror above the tap, up close"],
    evening: ["Le même miroir le soir, seul allumé", "The same mirror in the evening, the only light on"],
  }),
  "miroir-goutte-led": atelier("miroir-goutte-led", ["Miroir goutte rétroéclairé", "Drop-shaped backlit mirror"], {light: ["warm", "neutral"]}, {
    whole: ["Miroir en forme de goutte rétroéclairé au-dessus d’une vasque posée", "Drop-shaped backlit mirror above a countertop basin"],
    side: ["Le miroir goutte vu de côté, décollé du mur", "The drop mirror from the side, held off the wall"],
    close: ["Le haut étroit du miroir et son halo, de près", "The narrow top of the mirror and its glow, up close"],
    close2: ["Le bas arrondi du miroir au-dessus de la vasque, de près", "The rounded bottom of the mirror above the basin, up close"],
    evening: ["Le même miroir le soir, seul allumé", "The same mirror in the evening, the only light on"],
  }),
  "miroir-nuage-led": atelier("miroir-nuage-led", ["Miroir nuage rétroéclairé", "Cloud-shaped backlit mirror"], {light: ["warm", "neutral"]}, {
    whole: ["Miroir nuage rétroéclairé, en largeur, au-dessus d’une double vasque", "Wide cloud-shaped backlit mirror above a double basin"],
    side: ["Le miroir nuage vu de côté, décollé du mur", "The cloud mirror from the side, held off the wall"],
    close: ["Une courbe du miroir et sa lumière, de près", "A curve of the mirror and its light, up close"],
    close2: ["Le bas du miroir au-dessus des vasques, de près", "The bottom of the mirror above the basins, up close"],
    evening: ["Le même miroir le soir, seul allumé", "The same mirror in the evening, the only light on"],
  }),
  "miroir-salon-logo": atelier("miroir-salon-logo", ["Miroir de salon avec logo", "Salon mirror with your logo"], {light: ["warm", "neutral"]}, {
    whole: ["Deux miroirs en arche éclairés dans un salon de coiffure, un logo gravé en haut du verre", "Two lit arch mirrors in a hair salon, a logo etched at the top of the glass"],
    side: ["Les miroirs en arche vus de côté, leur bord lumineux", "The arch mirrors from the side, showing their lit edge"],
    close: ["Le logo gravé et éclairé dans le verre, de près", "The etched, lit logo in the glass, up close"],
    close2: ["Le bas du miroir et la tablette du poste, de près", "The bottom of the mirror and the station’s shelf, up close"],
    evening: ["Le même salon le soir, éclairé par ses miroirs", "The same salon in the evening, lit by its mirrors"],
  }),
  // the single pieces and the sets of 2026-12-30 (CON-167), made with ChatGPT from drawings to scale (scripts/catalogue/codex-pieces.mjs)
  "mur-tv-complet": piece("mur-tv-complet", {
    whole: ["Mur TV complet : tasseaux, LED autour, niche éclairée et tiroir suspendu", "Complete TV wall: slats, LED all around, lit niche and floating drawer"],
    side: ["Le mur TV vu de côté, le tiroir et le panneau décollés du mur", "The TV wall from the side, the drawer and the panel standing off the wall"],
    close: ["La niche éclairée dans les tasseaux, de près", "The lit niche in the slats, up close"],
  }, { key: "wood", first: "oak", others: { walnut: labels.walnut, black: labels.black } }),
  "entree-demi-lune-bois": piece("entree-demi-lune-bois", {
    whole: ["Miroir demi-lune éclairé, coupé net par un pan de tasseaux", "Lit half-moon mirror, cut clean by a panel of slats"],
    side: ["Le miroir demi-lune vu de côté, la lumière derrière le verre", "The half-moon mirror from the side, the light behind the glass"],
    close: ["La ligne où les tasseaux coupent le miroir, de près", "The line where the slats cut the mirror, up close"],
  }, { key: "wood", first: "walnut", others: { oak: labels.oak, black: labels.black } }),
  "tiroir-suspendu": piece("tiroir-suspendu", {
    whole: ["Tiroir suspendu de 100 × 22 × 30 cm", "Floating drawer, 100 × 22 × 30 cm"],
    side: ["Le tiroir suspendu entrouvert, vu de côté", "The floating drawer half open, from the side"],
    close: ["L’angle du tiroir et sa gorge, de près", "The corner of the drawer and its groove, up close"],
  }, DECORS),
  "niche-murale": [...piece("niche-murale", {
    whole: ["Niche murale ouverte de 1 m", "1 m open wall niche"],
    side: ["La niche murale vue de côté, ses 30 cm de profondeur", "The wall niche from the side, 30 cm deep"],
    close: ["Une case de la niche et l’angle du bois, de près", "One compartment of the niche and the corner of the wood, up close"],
  }, DECORS), { ...pic("niche-murale-led", "packshot", ["Niche murale de 1 m éclairée par une LED", "1 m wall niche lit by an LED"]), shows: { colour: "sonoma", led: "yes" } }],
  "vitre-niche": piece("vitre-niche", {
    whole: ["Niche fermée par une vitre", "Niche closed by a glass"],
    side: ["La vitre de la niche vue de côté, avec ses reflets", "The glass of the niche from the side, with its reflections"],
    close: ["Le bord poli de la vitre, de près", "The polished edge of the glass, up close"],
  }),
  "miroir-duo": mirrorSet("miroir-duo", {
    whole: ["Deux miroirs capsule assortis au-dessus d’une console", "Two matching capsule mirrors above a console"],
    side: ["Les deux miroirs assortis vus de côté", "The two matching mirrors from the side"],
    close: ["Le haut arrondi d’un miroir et son contour fin, de près", "The rounded top of a mirror and its thin edge, up close"],
  }, ["Les deux miroirs assortis au-dessus d’une double vasque", "The two matching mirrors above a double basin"], EDGES),
  "miroir-trio": mirrorSet("miroir-trio", {
    whole: ["Trois hauts miroirs assortis au-dessus d’un canapé", "Three tall matching mirrors above a sofa"],
    side: ["Les trois miroirs vus de côté, à intervalles réguliers", "The three mirrors from the side, evenly spaced"],
    close: ["Les angles de deux miroirs voisins, de près", "The corners of two neighbouring mirrors, up close"],
  }, ["Les trois miroirs au-dessus d’un buffet de salle à manger", "The three mirrors above a dining room sideboard"], EDGES),
  "miroir-vagues-jumelles": mirrorSet("miroir-vagues-jumelles", {
    whole: ["Deux miroirs coupés dans la même vague, l’un dans le creux de l’autre", "Two mirrors cut along the same wave, one fitting the other"],
    side: ["Les deux miroirs vague vus de côté", "The two wavy mirrors from the side"],
    close: ["La vague où les deux contours se suivent, de près", "The wave where the two edges follow each other, up close"],
  }, ["Les deux miroirs vague dans une entrée", "The two wavy mirrors in an entrance hall"], EDGES),
  "miroir-sur-support": piece("miroir-sur-support", {
    whole: ["Grand miroir en arche posé au sol sur son support", "Tall arch mirror standing on its support"],
    side: ["Le miroir vu de côté, son support replié derrière lui", "The mirror from the side, its support behind it"],
    close: ["Le haut de l’arche et son contour fin, de près", "The top of the arch and its thin edge, up close"],
  }, EDGES),
  // the pairs, trios and larger sets (scripts/catalogue/mirror-sets.mjs)
  "miroir-duo-arches": mirrorSet("miroir-duo-arches", {
    whole: ["Deux miroirs arche rétroéclairés au-dessus d’une double vasque", "Two backlit arch mirrors above a double basin"],
    side: ["Les deux arches vues de côté, décollées du mur", "The two arches from the side, held off the wall"],
    close: ["Le haut arrondi d’une arche et son halo, de près", "The round top of an arch and its glow, up close"],
  }, ["Les deux arches dans un cabinet de toilette aux zelliges verts", "The two arches in a powder room with green zellige"], LIGHTS),
  "miroir-duo-ovales": mirrorSet("miroir-duo-ovales", {
    whole: ["Deux miroirs ovales rétroéclairés au-dessus d’une double vasque", "Two backlit oval mirrors above a double basin"],
    side: ["Les deux ovales vus de côté", "The two ovals from the side"],
    close: ["La courbe d’un ovale et sa lumière, de près", "The curve of an oval and its light, up close"],
  }, ["Les deux ovales dans une salle d’eau en tadelakt", "The two ovals in a tadelakt guest bathroom"], LIGHTS),
  "miroir-duo-rectangles": mirrorSet("miroir-duo-rectangles", {
    whole: ["Deux miroirs rectangulaires rétroéclairés au-dessus d’une double vasque", "Two backlit rectangular mirrors above a double basin"],
    side: ["Les deux rectangles vus de côté", "The two rectangles from the side"],
    close: ["Un angle arrondi et sa lumière, de près", "A rounded corner and its light, up close"],
  }, ["Les deux rectangles dans une salle de bain en travertin", "The two rectangles in a travertine bathroom"], LIGHTS),
  "miroir-duo-galets": mirrorSet("miroir-duo-galets", {
    whole: ["Un grand et un petit miroir galet rétroéclairés au-dessus d’une vasque", "A large and a small backlit pebble mirror above a basin"],
    side: ["Les deux galets vus de côté", "The two pebbles from the side"],
    close: ["L’espace entre les deux galets, de près", "The gap between the two pebbles, up close"],
  }, ["Les deux galets au-dessus d’une console d’entrée", "The two pebbles above a hallway console"], LIGHTS),
  "miroir-trio-ronds": mirrorSet("miroir-trio-ronds", {
    whole: ["Trois miroirs ronds rétroéclairés, du plus grand au plus petit", "Three backlit round mirrors, from the largest to the smallest"],
    side: ["Les trois ronds vus de côté", "The three circles from the side"],
    close: ["Les deux petits ronds, de près", "The two smaller circles, up close"],
  }, ["Les trois ronds au-dessus d’une commode de chambre", "The three circles above a bedroom chest of drawers"], LIGHTS),
  "miroir-duo-eclipse": mirrorSet("miroir-duo-eclipse", {
    whole: ["Un petit miroir rond emboîté dans un grand, au-dessus d’une console", "A small round mirror set into a large one, above a console"],
    side: ["Les deux ronds emboîtés vus de côté", "The two interlocking circles from the side"],
    close: ["La ligne où le petit rond entre dans le grand, de près", "The line where the small circle meets the large one, up close"],
  }, ["Les deux ronds au-dessus d’un canapé", "The two circles above a sofa"], EDGES),
  "miroir-duo-demi-lunes": mirrorSet("miroir-duo-demi-lunes", {
    whole: ["Deux miroirs demi-lune décalés au-dessus d’un banc", "Two shifted half-moon mirrors above a bench"],
    side: ["Les deux demi-lunes vues de côté", "The two half-moons from the side"],
    close: ["Les deux bords droits qui se longent, de près", "The two straight edges running side by side, up close"],
  }, ["Les deux demi-lunes près d’un lit", "The two half-moons beside a bed"], EDGES),
  "miroir-trio-arches": mirrorSet("miroir-trio-arches", {
    whole: ["Trois miroirs arche au-dessus d’un buffet, le plus grand au milieu", "Three arch mirrors above a sideboard, the tallest in the middle"],
    side: ["Les trois arches vues de côté", "The three arches from the side"],
    close: ["Le haut de deux arches voisines, de près", "The tops of two neighbouring arches, up close"],
  }, ["Les trois arches dans une salle à manger de riad", "The three arches in a riad dining room"], EDGES),
  "miroir-trio-galets": mirrorSet("miroir-trio-galets", {
    whole: ["Trois miroirs galet au-dessus d’un canapé", "Three pebble mirrors above a sofa"],
    side: ["Les trois galets vus de côté", "The three pebbles from the side"],
    close: ["Deux galets qui se frôlent, de près", "Two pebbles nearly touching, up close"],
  }, ["Les trois galets dans une grande entrée", "The three pebbles in a wide hallway"], EDGES),
  "miroir-trio-vagues": mirrorSet("miroir-trio-vagues", {
    whole: ["Trois miroirs coupés par deux vagues au-dessus d’un buffet", "Three mirrors cut by two waves above a sideboard"],
    side: ["Les trois miroirs vus de côté", "The three mirrors from the side"],
    close: ["Une vague où deux contours se suivent, de près", "A wave where two edges follow each other, up close"],
  }, ["Les trois miroirs au-dessus d’une tête de lit", "The three mirrors above a headboard"], EDGES),
  "miroir-trio-capsules": mirrorSet("miroir-trio-capsules", {
    whole: ["Trois miroirs capsule en escalier dans une entrée", "Three stepped capsule mirrors in an entrance"],
    side: ["Les trois capsules vues de côté", "The three capsules from the side"],
    close: ["Le haut arrondi de deux capsules, de près", "The rounded tops of two capsules, up close"],
  }, ["Les trois capsules le long d’un escalier", "The three capsules along a staircase"], EDGES),
  "miroir-quatuor-rosace": mirrorSet("miroir-quatuor-rosace", {
    whole: ["Quatre quarts de miroir rond au-dessus d’un canapé", "Four quarters of a round mirror above a sofa"],
    side: ["Les quatre quarts vus de côté", "The four quarters from the side"],
    close: ["Le centre, où les quatre angles se rejoignent, de près", "The centre, where the four corners meet, up close"],
  }, ["Les quatre quarts au-dessus d’un buffet de salle à manger", "The four quarters above a dining room sideboard"], EDGES),
  // bouclé frames, salon logos and cut shapes (scripts/catalogue/mirror-shapes.mjs)
  "miroir-boucle-vague": boucle("miroir-boucle-vague", ["Grand miroir ondulé au cadre en tissu bouclé, dans une chambre", "Tall wavy mirror with a bouclé frame, in a bedroom"], ["Le miroir ondulé en bouclé dans une chambre de tous les jours", "The wavy bouclé mirror in an everyday bedroom"], ["Une vague du cadre et les boucles du tissu, de près", "One wave of the frame and the loops of the fabric, up close"]),
  "miroir-boucle-galet": boucle("miroir-boucle-galet", ["Grand miroir ovale au cadre en tissu bouclé, dans un salon", "Tall oval mirror with a bouclé frame, in a living room"], ["Le miroir ovale en bouclé dans un salon de tous les jours", "The oval bouclé mirror in an everyday living room"], ["Le haut arrondi du cadre en bouclé, de près", "The rounded top of the bouclé frame, up close"]),
  "miroir-boucle-rectangle": boucle("miroir-boucle-rectangle", ["Miroir rectangulaire en tissu bouclé, au verre de forme libre", "Rectangular bouclé mirror with a free-form glass"], ["Le miroir en bouclé dans une entrée de tous les jours", "The bouclé mirror in an everyday hallway"], ["Le cadre en bouclé là où il s’élargit, de près", "The bouclé frame where it widens, up close"]),
  "miroir-logo-capsule": single("miroir-logo-capsule", ["Miroir capsule éclairé avec un logo gravé, dans un salon de coiffure", "Lit capsule mirror with an etched logo, in a hair salon"], ["Le miroir à logo dans un salon de coiffure de quartier", "The logo mirror in a neighbourhood hair salon"], ["Le logo gravé et le contour lumineux, de près", "The etched logo and the glowing outline, up close"], LIGHTS),
  "miroir-logo-rectangle": single("miroir-logo-rectangle", ["Grand miroir rectangulaire éclairé avec un logo gravé, dans un institut", "Large lit rectangular mirror with an etched logo, in a beauty salon"], ["Le grand miroir à logo dans un petit institut", "The large logo mirror in a small beauty salon"], ["Le logo gravé dans le verre, de près", "The logo etched in the glass, up close"], LIGHTS),
  "miroir-visage-led": single("miroir-visage-led", ["Miroir en forme de visage de profil, éclairé par l’arrière", "Mirror in the shape of a face in profile, lit from behind"], ["Le miroir visage dans le coin d’attente d’un salon", "The face mirror in a salon’s waiting corner"], ["Le nez et les lèvres du profil, de près", "The nose and lips of the profile, up close"], LIGHTS),
  "miroir-ourson-led": single("miroir-ourson-led", ["Miroir en forme d’ourson debout, éclairé, dans une chambre d’enfant", "Mirror in the shape of a standing bear, lit, in a child’s bedroom"], ["Le miroir ourson dans une chambre d’enfant de tous les jours", "The bear mirror in an everyday child’s bedroom"], ["Une oreille de l’ourson et sa lumière, de près", "One ear of the bear and its light, up close"], LIGHTS),
  "miroir-panda-led": single("miroir-panda-led", ["Miroir en forme de tête de panda, éclairé, au-dessus d’un lavabo", "Mirror in the shape of a panda’s head, lit, above a basin"], ["Le miroir panda dans une salle de bain familiale", "The panda mirror in a family bathroom"], ["Une oreille du panda et sa lumière, de près", "One ear of the panda and its light, up close"], LIGHTS),
  "miroir-sonboula": [...single("miroir-sonboula", ["Grand miroir de forme libre posé contre un mur, près d’un olivier", "Tall free-form mirror leaning on a wall, beside an olive tree"], ["Le miroir Sonboula dans l’entrée d’une maison", "The Sonboula mirror in a family hallway"], ["Le bord poli du verre dans une courbe, de près", "The polished edge of the glass along a curve, up close"]), ...litSizes("miroir-sonboula", ["Grand miroir de forme libre", "Tall free-form mirror"], ["60x150", "80x180"])],
  "miroir-grande-arche": [...single("miroir-grande-arche", ["Très grand miroir arche posé au sol dans un salon", "Extra-large arch mirror standing in a living room"], ["La grande arche dans un salon marocain de tous les jours", "The large arch in an everyday Moroccan living room"], ["Le bord poli du haut de l’arche, de près", "The polished edge at the top of the arch, up close"]), ...litSizes("miroir-grande-arche", ["Très grand miroir arche", "Extra-large arch mirror"], ["90x180", "110x200"])],
  "miroir-duo-facettes": [...single("miroir-duo-facettes", ["Deux miroirs à pans coupés au-dessus d’un canapé en cuir", "Two faceted mirrors above a leather sofa"], ["Les deux miroirs à pans coupés dans un salon de tous les jours", "The two faceted mirrors in an everyday living room"], ["Là où les deux miroirs se rapprochent, de près", "Where the two mirrors come close, up close"], EDGES), { ...pic("miroir-duo-facettes-led", "packshot", ["Deux miroirs à pans coupés, LED allumées", "Two faceted mirrors, LEDs on"]), shows: { strip: "brass", led: "yes" } }],
};

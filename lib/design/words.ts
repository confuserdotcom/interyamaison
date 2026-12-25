// A design's pieces in words, the same in the studio, the cart, the admin and a quote.
import { PL } from "@/components/studio/studioCopy";
import { opens, wallWords } from "@/lib/boiserie";
import { type MirrorSpec, isRound } from "@/lib/mirror";
import { colorLabel, isTube, nearestLed } from "@/lib/neon/spectrum";
import { designRows } from "@/lib/requests/design";
import { studioWords } from "@/lib/shop/copy/studio";
import { type PieceSpec, artworkName, cropped, madeOf, neonHeight, neonIcon, neonSecondColor } from "@/lib/shop/pieces";
import { type Locale, dicts, shapeName } from "@/lib/site";
import { type DesignDocument, type DesignItem, mirrorSpecOf } from "./document";

/** a piece on the wall in a few words, the same in the list, the summary and the cart: "Néon « salam »", "Miroir, forme ronde, Ø 70 cm" */
export function itemName(item: DesignItem, lang: Locale): string {
  const p = item.piece;
  const type = studioWords[lang].types[p.kind];
  switch (p.kind) {
    case "mirror": {
      const shape = shapeName(dicts[lang], p.shape).toLowerCase();
      const size = isRound(p.shape) ? `Ø ${p.width} cm` : `${p.width} × ${p.height} cm`;
      // the shape names are feminine in French ("forme ronde")
      return `${type}${lang === "fr" ? ", forme" : ""} ${shape}, ${size}${p.qty > 1 ? ` (× ${p.qty})` : ""}`;
    }
    case "neon": return `${type} « ${p.image ? PL[lang].neon.drawing : p.text.replace(/\n/g, " / ")} »`;
    case "wood": { const made = madeOf(p); return `${made ? wallWords(lang).works[made.work] : type} ${p.width} × ${p.height} cm`; }
    case "art": return `${type} ${p.width} × ${p.height} cm`;
    case "wallpaper": return `${type}, ${PL[lang].paper.patterns[p.pattern].toLowerCase()}`;
  }
}

/** what only some neons have: a second colour (CON-264), a shape beside the words (CON-266) */
function neonExtras(p: Extract<PieceSpec, { kind: "neon" }>, lang: Locale): [string, string][] {
  const n = PL[lang].neon, second = neonSecondColor(p), icon = neonIcon(p);
  return [
    ...(second ? [[n.color2, isTube(second) ? colorLabel(second, lang) : `${colorLabel(second, lang)} (${nearestLed(second).tube.label[lang]})`] as [string, string]] : []),
    ...(icon ? [[n.icon, `${n.icons[icon]} (${n.iconAts[p.iconAt ?? "end"].toLowerCase()})`] as [string, string]] : []),
  ];
}

/**
 * A yes-or-no choice that costs something, said in full: an order line keeps the values only, and a word
 * like "yes" would mean nothing there. What is charged must be written (CON-278).
 */
const option = (on: boolean, words: string): [string, string][] => (on ? [["Option", words]] : []);

/** a composed piece, the answers of the composer line by line */
function madeRows(p: Extract<PieceSpec, { kind: "wood" }>, lang: Locale): [string, string][] {
  const w = madeOf(p), t = wallWords(lang), fr = lang === "fr";
  if (!w) return [];
  const held = [w.unit ? t.unit[w.work] : undefined, ...w.storage.map((x) => t.storage[x])].filter(Boolean).join(", ");
  return [
    [fr ? "Ouvrage" : "Piece", t.works[w.work]], [fr ? "Style" : "Style", t.panels[w.panel]], [fr ? "Finition" : "Finish", `${t.woods[w.wood]}, ${t.materials[w.material]}`],
    ...(held ? [[fr ? "Rangements" : "Storage", held] as [string, string]] : []), ...(opens(w) ? [[fr ? "Ouverture" : "Opening", t.openings[w.opening]] as [string, string]] : []),
    [dicts[lang].studio.dimensions, `${w.width} × ${w.height} cm`], ...(w.light.length ? [["LED", w.light.map((l) => t.lights[l]).join(", ")] as [string, string]] : []),
  ];
}

/** a piece other than a mirror, line by line */
export function pieceRows(piece: PieceSpec, lang: Locale): [string, string][] {
  const pl = PL[lang];
  const low = (v: string) => v.toLocaleLowerCase(lang);
  switch (piece.kind) {
    case "neon": return [[lang === "fr" ? "Texte" : "Text", piece.image ? pl.neon.drawing : `« ${piece.text.replace(/\n/g, " / ")} »`], [pl.neon.font, pl.neon.fonts[piece.font]], [pl.neon.color, isTube(piece.color) || piece.color === "rgb" ? colorLabel(piece.color, lang) : `${colorLabel(piece.color, lang)} (${nearestLed(piece.color).tube.label[lang]})`], ...neonExtras(piece, lang), [dicts[lang].studio.dimensions, `${piece.width} × ${neonHeight(piece)} cm`], [pl.neon.backing, pl.neon.backings[piece.backing]], ...option(piece.outdoor, pl.neon.outdoor), ...(piece.fx === "steady" ? [] : [[pl.neon.fx, pl.neon.fxs[piece.fx]] as [string, string]])];
    case "art": return [[pl.art.art, piece.image ? pl.art.own : artworkName(piece.art, lang)], [pl.art.size, `${piece.width} × ${piece.height} cm`], [pl.art.frame, [pl.art.frames[piece.frame], ...(piece.frame === "none" ? [] : [low(pl.art.edges[piece.edge ?? "thin"])]), ...(piece.mat ? [low(pl.art.mat)] : [])].join(", ")], ...(piece.image && cropped(piece) ? [[pl.art.crop, `zoom ${piece.zoom ?? 100} %, ${piece.cx ?? 50} / ${piece.cy ?? 50}`] as [string, string]] : [])];
    case "wood": if (piece.made) return madeRows(piece, lang); return [[pl.wood.style, pl.wood.styles[piece.style]], [pl.wood.wood, pl.wood.woods[piece.wood]], [dicts[lang].studio.dimensions, `${piece.width} × ${piece.height} cm`], ...option(piece.led, pl.wood.led)];
    case "wallpaper": return [[pl.paper.pattern, pl.paper.patterns[piece.pattern]], [pl.paper.color, pl.paper.colors[piece.color]], [pl.paper.area, `${piece.area} m²`], ...(piece.hanging ? option(true, pl.paper.hanging) : option(true, lang === "fr" ? "Sans pose" : "Not hung by the atelier"))];
  }
}

/** a mirror of the design as the studio and the admin work with it, in the design's room; null for another piece */
export const mirrorOf = (doc: DesignDocument, item: DesignItem): MirrorSpec | null =>
  item.piece.kind === "mirror" ? mirrorSpecOf(doc, { ...item, piece: item.piece }) : null;

/** any piece of the design, line by line */
export function itemRows(doc: DesignDocument, item: DesignItem, lang: Locale): [string, string][] {
  const mirror = mirrorOf(doc, item);
  return mirror ? designRows(mirror, lang) : pieceRows(item.piece as PieceSpec, lang);
}

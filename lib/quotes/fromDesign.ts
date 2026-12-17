// The lines of a quote made from a request's design (CON-21): one per piece on the wall, with its
// words and sizes. The prices stay at 0: the team sets them (nothing here computes one).
import { type DesignDocument, withInHand } from "@/lib/design/document";
import { itemRows, mirrorOf } from "@/lib/design/words";
import { toQuery } from "@/lib/mirror";
import { shopCopy } from "@/lib/shop/copy";
import { type PieceSpec, pieceToQuery } from "@/lib/shop/pieces";
import { type Line, designLine } from "./lines";

export function quoteLines(doc: DesignDocument): Line[] {
  return doc.items.map((item) => {
    const rows = itemRows(doc, item, "fr");
    const design = withInHand(doc, item);
    const mirror = mirrorOf(doc, item);
    // {v, query, spec} is what production and the stock read from a mirror's line
    if (mirror) return designLine(rows, { v: 1, query: toQuery(mirror), spec: mirror, design }, mirror.qty);
    const piece = item.piece as PieceSpec;
    return {
      kind: "item", label: `${shopCopy.fr.studio.types[piece.kind]} sur mesure`, detail: rows.map(([k, v]) => `${k} : ${v}`).join("\n"),
      qty: 1, unit_c: 0, discount_c: 0, design: { config: { type: piece.kind, query: pieceToQuery(piece) }, design },
    };
  });
}

// The design an order line carries (CON-20, ADR 0025): the whole wall as the client made it, with
// the ordered piece first. The address next to it (`config.query`) holds the piece alone and stays
// what the line is priced from; the design is for the atelier's eyes and never changes a price.
import { type DesignDocument, type MirrorPiece, mirrorSpecOf, parseDocument, toAddress } from "./document";
import { fromQuery } from "@/lib/mirror";
import { type PieceKind, pieceFromQuery, pieceToQuery } from "@/lib/shop/pieces";
import { type Product, finishOf } from "@/lib/shop/catalog";
import { productLineText } from "@/lib/shop/order";
import type { Quote } from "@/lib/shop/pricing";

/**
 * What a cart line says about a catalogue piece placed in the studio: product, size, finish and the
 * option choices it was priced with (CON-160). Without the choices the cart would reprice it with each
 * group's first value, and the client would see one price in the studio and another in the cart.
 * `q` is the studio quote of the piece (priceFor with the product), never an estimate.
 */
export function catalogueLine(p: Product, q: Pick<Quote, "variant" | "finish" | "choices">, lang: "fr" | "en") {
  const v = p.variants.find((x) => x.id === q.variant)!;
  // finishOf, as the cart reads it back: a neon colour off the preset list is still this product's finish
  const f = finishOf(p, q.finish);
  const choices = q.choices && Object.keys(q.choices).length ? { choices: q.choices } : {};
  return { kind: "product" as const, slug: p.slug, variant: v.id, finish: f?.id, ...choices, ...productLineText(p, v, f, lang, q.choices) };
}

/** more than four pieces with the longest outlines need; a design over it is left out, the order still goes through */
export const MAX_DESIGN_CHARS = 20_000;

/** a mirror's own choices, without how many hang together: a line counts those as its quantity */
const mirrorKey = ({ kind: _k, qty: _q, arr: _a, gap: _g, ...own }: MirrorPiece) => JSON.stringify(Object.entries(own).sort(([a], [b]) => (a < b ? -1 : 1)));

/** A design sent with an order line, checked and within limits, or null when it is not one. */
export function readDesign(input: unknown): DesignDocument | null {
  if (!input || typeof input !== "object") return null;
  try {
    if (JSON.stringify(input).length > MAX_DESIGN_CHARS) return null;
  } catch { return null; }
  return parseDocument(input);
}

/**
 * Whether the design's first piece is the one this address describes. The two come from the browser
 * side by side: without this check a line could be priced as a small neon and drawn as a big one.
 */
export function designMatches(doc: DesignDocument, type: "mirror" | PieceKind, query: string): boolean {
  const piece = doc.items[0].piece;
  if (piece.kind !== type) return false;
  const q = new URLSearchParams(query);
  if (piece.kind === "mirror") {
    const { room: _r, wall: _w, floor: _f, decor: _d, style: _s, ww: _ww, wh: _wh, x: _x, y: _y, ...own } = fromQuery(q);
    return mirrorKey(piece) === mirrorKey({ kind: "mirror", ...own });
  }
  return pieceToQuery(piece) === pieceToQuery(pieceFromQuery(piece.kind, q));
}

/** the piece in hand, as priceFor takes it */
export const specInHand = (doc: DesignDocument) => {
  const item = doc.items[0];
  return item.piece.kind === "mirror" ? mirrorSpecOf(doc, { ...item, piece: item.piece }) : item.piece;
};

/**
 * The studio address that opens what was ordered: the whole wall when the line or the atelier item
 * kept its design, else the piece alone (orders from before CON-20, quotes from a request). Null
 * when there is nothing to open. Takes a shop order's line or an atelier order's `design`.
 */
export function studioQuery(x: unknown): string | null {
  const o = (x && typeof x === "object" ? x : {}) as { design?: unknown; config?: { query?: unknown } | null; query?: unknown };
  const doc = readDesign(o.design);
  if (doc) return toAddress(doc);
  const q = o.config?.query ?? o.query;
  return typeof q === "string" && q ? q : null;
}

// The server's price of each line of an order (and of a cart being looked at). Apart from order.ts so
// that the pages, which only show orders, do not carry it.
import { fromQuery } from "@/lib/mirror";
import { designMatches, readDesign, specInHand } from "@/lib/design/orderLine";
import { photoRef } from "@/lib/uploads/photo";
import { finishOf } from "./catalog";
import { productSide, studioSide } from "./delivery";
import { productLineText } from "./lineText";
import type { CartLine, LiveLine } from "./order";
import { pieceFromQuery } from "./pieces";
import { type Priced, type Quote, priceFor } from "./pricing";
import type { Deal } from "./promotions";
import { resolveConfiguration } from "./rules";
import type { ShopSettings } from "./settings";

/**
 * The real price of a line, never the one the browser sent: catalogue pieces
 * from the catalogue, studio pieces from the rates. Null when the line names
 * something that does not exist. A catalogue line's title and detail are written
 * here too, in `lang`, so the order says what was priced.
 */
export function priceLine(line: CartLine, products: Priced[], s: Pick<ShopSettings, "rates">, deal?: Deal, lang: "fr" | "en" = "fr"): CartLine | null {
  // whatever old price or promotion the browser sent is dropped; only priceFor's count
  const rest: CartLine = { ...line };
  delete rest.was;
  delete rest.promo;
  // and its size: a browser that says "small" would not pay for a large delivery
  delete rest.side;
  // the design stays only once checked against what is priced below
  delete rest.design;
  const design = readDesign(line.design);
  // only a client photo the site stored travels with an order, by its site address (CON-209)
  const photo = photoRef(line.upload);
  if (photo) rest.upload = photo;
  else delete rest.upload;
  const sized = (side: number | undefined) => (side ? { side } : {});
  const keep = (q: Quote) => (q.promotion ? { unit: q.unit, was: q.was, promo: q.promotion } : { unit: q.unit });
  if (line.kind === "product") {
    const p = products.find((x) => x.slug === line.slug && x.active !== false);
    if (!p) return null;
    // a size, finish or choice the catalogue does not sell is refused, never priced as another one (CON-99),
    // and so is a mix the atelier does not make (ADR 0014)
    const r = resolveConfiguration(p, { size: line.variant, finish: line.finish, choices: line.choices });
    if (!r.ok) return null;
    const v = p.variants.find((x) => x.id === r.configuration.size)!;
    // a piece the atelier quotes has no price to charge (onQuote): it is asked for, never ordered (CON-457)
    if (!v.price) return null;
    const f = finishOf(p, r.configuration.finish);
    const ch = r.configuration.choices;
    const q = priceFor({ from: "product", product: p, variant: v.id, finish: f?.id, choices: ch }, s.rates, deal);
    // the words on the order come from what was priced, not from the browser; every group is written down
    const choices = Object.keys(ch).length ? { choices: ch } : {};
    if (!Object.keys(ch).length) delete rest.choices;
    // a catalogue piece placed in the studio: its design is kept when it is this product, size and finish,
    // with every option the studio draws as ordered (CON-160), so the atelier never sees another piece
    const drawn = design && design.items[0].piece.kind === p.config?.type ? priceFor({ from: "studio", spec: specInHand(design), product: p }, s.rates) : null;
    const drawsAsOrdered = (p.options ?? []).every((g) => !g.studio || drawn?.choices?.[g.id] === ch[g.id]);
    const seen = design && drawn && !drawn.changed && drawn.variant === v.id && drawn.finish === f?.id && drawsAsOrdered ? { design } : {};
    return { ...rest, ...choices, ...seen, ...productLineText(p, v, f, lang, ch), ...keep(q), estimate: false, madeToOrder: p.madeToOrder || !!line.upload, fragile: !!p.fragile, ...sized(productSide(p, v.id)) };
  }
  if (!line.config) return null;
  const query = new URLSearchParams(line.config.query);
  const spec = line.config.type === "mirror" ? { ...fromQuery(query), qty: 1 } : pieceFromQuery(line.config.type, query);
  // changed from a product: priced from it. One no longer sold is refused, never priced as something else (CON-99)
  const product = line.slug ? products.find((x) => x.slug === line.slug && x.active !== false && x.config?.type === line.config!.type) : null;
  if (product === undefined) return null;
  const q = priceFor({ from: "studio", spec, product, qty: 1 }, s.rates, deal);
  const seen = design && designMatches(design, line.config.type, line.config.query) ? { design } : {};
  return { ...rest, ...seen, ...keep(q), estimate: !product || q.estimate, madeToOrder: true, fragile: line.config.type === "mirror", ...sized(studioSide(spec)) };
}

/**
 * The cart's lines as priceLine sees them now. One it refuses stays in the list, marked, so the
 * client sees which line blocks the order; its stored price must not be shown or added up.
 */
export const liveLines = (lines: CartLine[], products: Priced[], s: Pick<ShopSettings, "rates">, deal?: Deal, lang: "fr" | "en" = "fr"): LiveLine[] =>
  lines.map((l) => priceLine(l, products, s, deal, lang) ?? { ...l, gone: true });

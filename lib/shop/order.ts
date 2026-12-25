import { z } from "zod";
import { mad } from "./money";
import { productLineText } from "./lineText";
import { fromQuery } from "@/lib/mirror";
import { type PieceKind, pieceFromQuery } from "./pieces";
import { finishOf } from "./catalog";
import type { Choices } from "./choices";
import { resolveConfiguration } from "./rules";
import { type Priced, type Quote, priceFor, roundDeposit } from "./pricing";
import type { Applied, Deal } from "./promotions";
import { deliveryFor, productSide, studioSide } from "./delivery";
import { type PaymentId, type ShopSettings, paymentIds } from "./settings";
import { photoRef } from "@/lib/uploads/photo";
import type { DesignDocument } from "@/lib/design/document";
import { designMatches, readDesign, specInHand } from "@/lib/design/orderLine";

/** one row of the order: a catalogue piece, or a piece drawn in the studio */
export type CartLine = {
  id: string;
  kind: "product" | "custom";
  /** catalogue piece; on a studio piece, the product it was changed from: its price starts there (CON-278) */
  slug?: string;
  variant?: string;
  finish?: string;
  /** catalogue piece: its option choices, group id to value id (CON-156) */
  choices?: Choices;
  /** studio piece: its type and the link query that describes it */
  config?: { type: "mirror" | PieceKind; query: string };
  /** made in the studio: the whole wall, this piece first (CON-20). For the atelier to look at; never priced from */
  design?: DesignDocument;
  /** a picture the customer sent (photo, drawing, logo) */
  upload?: string;
  title: string;
  detail: string;
  image?: string;
  qty: number;
  /** dirhams, each, after any promotion; recomputed on the server */
  unit: number;
  /** the list price of one piece when a promotion applied; kept on the order (ADR 0006) */
  was?: number;
  /** the promotion applied, copied so a later change never alters the order */
  promo?: Applied;
  estimate: boolean;
  madeToOrder: boolean;
  fragile: boolean;
  /** longest side in cm, written by priceLine: above a limit the piece adds to the delivery (CON-299) */
  side?: number;
};

export const lineSchema = z.object({
  id: z.string().max(64),
  kind: z.enum(["product", "custom"]),
  slug: z.string().max(80).optional(),
  variant: z.string().max(40).optional(),
  finish: z.string().max(40).optional(),
  choices: z.record(z.string().max(40), z.string().max(40)).refine((c) => Object.keys(c).length <= 12).optional(),
  config: z.object({ type: z.enum(["mirror", "neon", "art", "wood", "wallpaper"]), query: z.string().max(600) }).optional(),
  // checked by priceLine (readDesign): a design that does not hold is left out, it never refuses an order
  design: z.unknown().optional(),
  upload: z.string().max(400).optional(),
  title: z.string().max(120),
  detail: z.string().max(400),
  image: z.string().max(400).optional(),
  qty: z.number().int().min(1).max(20),
  unit: z.number().min(0),
  estimate: z.boolean(),
  madeToOrder: z.boolean(),
  fragile: z.boolean(),
});

export const checkoutSchema = z.object({
  lines: z.array(lineSchema).min(1).max(30),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^\+?[\d\s.-]{8,20}$/),
  email: z.union([z.literal(""), z.string().trim().email().max(120)]).optional(),
  city: z.string().trim().min(2).max(60),
  address: z.string().trim().max(240).optional(),
  zone: z.string().max(20),
  payment: z.enum(paymentIds),
  note: z.string().trim().max(800).optional(),
  lang: z.enum(["fr", "en"]),
  /** a promotion code the visitor typed (ADR 0006); checked on the server, ignored when unknown */
  code: z.string().trim().max(24).optional(),
  /** a hidden field people never fill; bots do */
  website: z.string().max(0).optional(),
  /** one per attempt, made by the checkout: the same attempt sent twice is stored once (CON-393) */
  key: z.string().uuid().optional(),
  /** the total the checkout was showing, in dirhams: never priced from, only compared (see wentUp) */
  seen: z.number().min(0).optional(),
});
export type Checkout = z.infer<typeof checkoutSchema>;

/**
 * A catalogue piece placed in the studio, as its cart line: product, size, finish and the option
 * choices it was priced with (CON-160). Without the choices, priceLine would reprice it with each
 * group's first value and the cart would show another price than the studio. `q` is the studio
 * quote of the piece (priceFor with the product), never an estimate.
 */
export function catalogueLine(p: Priced, q: Pick<Quote, "variant" | "finish" | "choices">, lang: "fr" | "en") {
  const v = p.variants.find((x) => x.id === q.variant)!;
  // finishOf, as priceLine reads it back: a neon colour off the preset list is still this product's finish
  const f = finishOf(p, q.finish);
  const choices = q.choices && Object.keys(q.choices).length ? { choices: q.choices } : {};
  return { kind: "product" as const, slug: p.slug, variant: v.id, finish: f?.id, ...choices, ...productLineText(p, v, f, lang, q.choices) };
}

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

/** a cart line as the cart shows it; `gone` when the catalogue no longer sells it as chosen (CON-106) */
export type LiveLine = CartLine & { gone?: true };

/**
 * The cart's lines as priceLine sees them now. One it refuses stays in the list, marked, so the
 * client sees which line blocks the order; its stored price must not be shown or added up.
 */
export const liveLines = (lines: CartLine[], products: Priced[], s: Pick<ShopSettings, "rates">, deal?: Deal, lang: "fr" | "en" = "fr"): LiveLine[] =>
  lines.map((l) => priceLine(l, products, s, deal, lang) ?? { ...l, gone: true });

export type Totals = { subtotal: number; delivery: number; /** the part of `delivery` large pieces add */ large?: number; total: number; deposit: number; balance: number; custom: boolean; estimate: boolean };

/** Throws on a zone the settings do not have: charging it as another zone would be a wrong price (CON-99). */
export function totals(lines: CartLine[], zoneId: string, s: ShopSettings): Totals {
  const subtotal = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const zone = s.zones.find((z) => z.id === zoneId);
  if (!zone) throw new Error(`unknown delivery zone: ${zoneId}`);
  const { amount: delivery, large } = deliveryFor(lines, zone, s);
  const total = subtotal + delivery;
  const custom = lines.some((l) => l.madeToOrder);
  const deposit = custom ? roundDeposit(total, s.depositPct) : 0;
  return { subtotal, delivery, large, total, deposit, balance: total - deposit, custom, estimate: lines.some((l) => l.estimate) };
}

/**
 * True when the order now costs more than the checkout was showing: a price went up, or a promotion
 * ended, while the client was on the page. They are asked to agree to the new total first (CON-420).
 * A lower total goes through: nobody is charged more than they saw.
 */
export const wentUp = (total: number, seen: number | undefined) => seen !== undefined && Math.round(total * 100) > Math.round(seen * 100);

/** the area the showroom is in: the only one whose clients can pay there (CON-291) */
export const SHOWROOM_ZONE = "oujda";

/**
 * Cash on delivery cannot hold a made-to-measure piece: those need a deposit first. Paying at the
 * showroom is for a delivery in Oujda: someone further away cannot drop in.
 */
export function allowedPayments(s: ShopSettings, custom: boolean, zoneId: string): PaymentId[] {
  return paymentIds.filter((id) => s.payments[id] && !(custom && id === "cod") && !(id === "showroom" && zoneId !== SHOWROOM_ZONE));
}

const REF_ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

/**
 * INT-7K3QXA4M9P: readable on the phone, no 0/O or 1/I. The reference is the only key to the
 * order page, so it comes from the crypto generator and has 10 characters: 32^10, about 10^15
 * values (CON-213). 32 divides 256, so `byte & 31` picks every letter equally often.
 */
export function orderRef(bytes: (n: number) => Uint8Array = randomBytes) {
  return `INT-${Array.from(bytes(10), (b) => REF_ABC[b & 31]).join("")}`;
}

/** The order page's address: 10 characters since CON-213, 6 before it, and those still open. */
export const ORDER_REF = /^INT-(?:[2-9A-Z]{6}|[2-9A-Z]{10})$/;


/** the message the customer sends on WhatsApp after ordering (or instead, when nothing could be stored) */
export function orderMessage(ref: string, lines: CartLine[], t: Totals, c: Pick<Checkout, "name" | "city" | "payment" | "lang">) {
  const en = c.lang === "en";
  // a promotion shows as the old price and its name, as on the screen (CON-81)
  const promo = (l: CartLine) => (l.promo && l.was ? (en ? ` (was ${mad(l.was * l.qty, c.lang)}, promotion “${l.promo.name}”)` : ` (au lieu de ${mad(l.was * l.qty, c.lang)}, promotion « ${l.promo.name} »)`) : "");
  const rows = lines.map((l) => `• ${l.qty} × ${l.title} — ${l.detail} — ${mad(l.unit * l.qty, c.lang)}${promo(l)}${l.estimate ? (en ? " (estimate)" : " (estimation)") : ""}`);
  return [
    en ? `Hello Interya, here is my order ${ref}:` : `Bonjour Interya, voici ma commande ${ref} :`,
    ...rows,
    `${en ? "Total" : "Total"} : ${mad(t.total, c.lang)}${t.deposit ? ` — ${en ? "deposit" : "acompte"} ${mad(t.deposit, c.lang)}` : ""}`,
    `${c.name}, ${c.city}`,
  ].join("\n");
}

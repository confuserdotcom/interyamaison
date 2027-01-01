// What the pages know about an order. The checks on what a browser sends are in orderSchema.ts and
// the pricing of its lines in priceLine.ts: only the server needs those, so no phone downloads them.
import { mad } from "./money";
import { productLineText } from "./lineText";
import type { PieceKind } from "./pieces";
import { finishOf } from "./catalog";
import type { Choices } from "./choices";
import { type Priced, type Quote, roundDeposit } from "./pricing";
import type { Applied } from "./promotions";
import { deliveryFor } from "./delivery";
import { type PaymentId, type ShopSettings, paymentIds } from "./settings";
import type { DesignDocument } from "@/lib/design/document";
import type { Checkout } from "./orderSchema";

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

/** a cart line as the cart shows it; `gone` when the catalogue no longer sells it as chosen (CON-106) */
export type LiveLine = CartLine & { gone?: true };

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

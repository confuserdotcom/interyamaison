import { type CartLine, type Totals } from "./order";
import { type Checkout } from "./orderSchema";
import { mad } from "./money";
import { studioQuery } from "@/lib/design/orderLine";
import { SITE_URL } from "@/lib/site";

type InsertError = { code?: string; message: string } | null;

export type StoreOutcome = { stored: true; ref: string; repeat?: true } | { stored: false; ref: string; reason: string };

/** the constraint that says this attempt was already stored (CON-393) */
const REPEAT = "shop_orders_idempotency_key_unique";

/**
 * Saves the order, drawing a new reference when one is already taken (three tries). Any other
 * error stops at once: the client is told the order was not saved, never "order received"
 * for an order that exists only in an inbox (CON-208, audit F03).
 *
 * A send that already reached the database (same idempotency key: the client tapped again after
 * the first answer was lost) is not an error and not a new order: `firstRef` reads the ref the
 * first send got, and the outcome says `repeat`, so nothing is mailed twice (CON-393).
 */
export async function storeOrder(
  insert: (ref: string) => PromiseLike<{ error: InsertError }>,
  newRef: () => string,
  firstRef?: () => PromiseLike<string | null>,
): Promise<StoreOutcome> {
  let ref = newRef();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await insert(ref);
    if (!error) return { stored: true, ref };
    if (error.code !== "23505") return { stored: false, ref, reason: error.message };
    if (error.message.includes(REPEAT)) {
      const first = firstRef ? await firstRef() : null;
      return first ? { stored: true, ref: first, repeat: true } : { stored: false, ref, reason: "repeat whose first order cannot be read" };
    }
    ref = newRef();
  }
  return { stored: false, ref, reason: "reference taken three times" };
}

type MailOrder = Pick<Checkout, "name" | "phone" | "email" | "city" | "address" | "zone" | "payment" | "note" | "lang">;

/**
 * The e-mail to the atelier. A saved order sends the order itself. An order the database refused
 * sends an alert instead: the client saw "not saved, try again", so the atelier knows who to
 * call if no retry follows.
 */
export function orderEmail(kind: "order" | "unsaved", ref: string, lines: CartLine[], t: Totals, c: MailOrder) {
  const rows = lines.map((l) => `${l.qty} × ${l.title} — ${l.detail} — ${mad(l.unit * l.qty)}${l.estimate ? " (estimation)" : ""}${l.promo ? ` (promo « ${l.promo.name} » : −${mad(l.promo.off * l.qty)}, prix catalogue ${mad((l.was ?? l.unit) * l.qty)})` : ""}${l.upload ? `\n   image : ${SITE_URL}${l.upload}` : ""}${studioQuery(l) ? `\n   3D : ${SITE_URL}/${c.lang}/configurateur?${studioQuery(l)}` : ""}`).join("\n");
  const head = kind === "order"
    ? `Nouvelle commande ${ref}`
    : `ALERTE : commande NON enregistrée (réf. ${ref} non valable).\nLa base de données a refusé l’enregistrement. Le client a vu « Votre commande n’a pas pu être enregistrée, réessayez ». S’il ne revient pas, rappelez-le.`;
  const text = `${head}\n\n${c.name} — ${c.phone}${c.email ? ` — ${c.email}` : ""}\n${c.city}, ${c.address ?? ""}\nLivraison : ${c.zone} — Paiement : ${c.payment}\n\n${rows}\n\nTotal ${mad(t.total)} (livraison ${mad(t.delivery)})${t.deposit ? `, acompte ${mad(t.deposit)}` : ""}\n${c.note ? `\nNote : ${c.note}` : ""}`;
  const subject = kind === "order"
    ? `Commande ${ref} — ${mad(t.total)} — ${c.name}`
    : `⚠ Commande non enregistrée — ${mad(t.total)} — ${c.name}`;
  const html = `<pre style="font:14px/1.5 system-ui">${text.replace(/[<>&]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[ch]!)}</pre>`;
  return { subject, text, html };
}

/**
 * The e-mail to a client who gave an address (CON-297): their number, their link and what they
 * ordered. Sent once, right after the order is saved.
 */
export function clientOrderEmail(ref: string, lines: CartLine[], t: Totals, c: Pick<MailOrder, "name" | "lang">) {
  const en = c.lang === "en";
  const link = `${SITE_URL}/${c.lang}/commande/${ref}`;
  const first = c.name.split(" ")[0];
  const rows = lines.map((l) => `${l.qty} × ${l.title}, ${l.detail} : ${mad(l.unit * l.qty, c.lang)}${l.estimate ? (en ? " (estimate)" : " (estimation)") : ""}`);
  const sums = [
    `${en ? "Delivery" : "Livraison"} : ${t.delivery ? mad(t.delivery, c.lang) : en ? "free, or quoted outside Morocco" : "offerte, ou sur devis hors du Maroc"}`,
    `Total : ${mad(t.total, c.lang)}`,
    ...(t.deposit ? [`${en ? "Deposit before we start" : "Acompte avant fabrication"} : ${mad(t.deposit, c.lang)}`] : []),
  ];
  const hello = en ? `Hello ${first},` : `Bonjour ${first},`;
  const intro = en ? `We have your order ${ref}. Follow it and see how to pay here:` : `Votre commande ${ref} est bien enregistrée. Suivez-la et voyez comment payer ici :`;
  const bye = en ? "Keep this link: it needs no password. Interya, Oujda" : "Gardez ce lien : il ne demande pas de mot de passe. Interya, Oujda";
  const esc = (x: string) => x.replace(/[<>&"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[ch]!);
  return {
    subject: en ? `Your Interya order ${ref}` : `Votre commande Interya ${ref}`,
    text: [hello, "", intro, link, "", ...rows, "", ...sums, "", bye].join("\n"),
    html: `<p>${esc(hello)}</p><p>${esc(intro)}<br><a href="${link}">${link}</a></p><ul>${rows.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p>${sums.map(esc).join("<br>")}</p><p>${esc(bye)}</p>`,
  };
}

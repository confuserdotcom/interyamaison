import { type CartLine, type Checkout, type Totals, mad } from "./order";
import { studioQuery } from "@/lib/design/orderLine";
import { SITE_URL } from "@/lib/site";

type InsertError = { code?: string; message: string } | null;

export type StoreOutcome = { stored: true; ref: string } | { stored: false; ref: string; reason: string };

/**
 * Saves the order, drawing a new reference when one is already taken (three tries). Any other
 * error stops at once: the client is told the order was not saved, never "order received"
 * for an order that exists only in an inbox (CON-208, audit F03).
 */
export async function storeOrder(insert: (ref: string) => PromiseLike<{ error: InsertError }>, newRef: () => string): Promise<StoreOutcome> {
  let ref = newRef();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await insert(ref);
    if (!error) return { stored: true, ref };
    if (error.code !== "23505") return { stored: false, ref, reason: error.message };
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

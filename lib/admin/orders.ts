/** order and payment states, in the team's words */
export const ORDER_STATUS = {
  new: { label: "Nouvelle", pill: "pill-brass" },
  confirmed: { label: "Confirmée", pill: "" },
  deposit_paid: { label: "Acompte reçu", pill: "pill-ok" },
  in_production: { label: "En fabrication", pill: "" },
  ready: { label: "Prête", pill: "pill-ok" },
  delivered: { label: "Livrée", pill: "pill-ok" },
  cancelled: { label: "Annulée", pill: "pill-bad" },
} as const;
export type OrderStatus = keyof typeof ORDER_STATUS;
export const orderStatuses = Object.keys(ORDER_STATUS) as OrderStatus[];

export const PAYMENT_STATUS = {
  unpaid: "Non payée", deposit_paid: "Acompte payé", paid: "Payée", refunded: "Remboursée",
} as const;
export type PaymentStatus = keyof typeof PAYMENT_STATUS;

export const PAYMENT_LABEL: Record<string, string> = {
  cod: "À la livraison", card: "Carte (CMI)", transfer: "Virement", cashplus: "CashPlus", wafacash: "Wafacash", paypal: "PayPal", showroom: "Au showroom",
};

/** the customer's number as a WhatsApp link, with a ready message */
export function customerWhatsApp(phone: string, text: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = `212${d.slice(1)}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

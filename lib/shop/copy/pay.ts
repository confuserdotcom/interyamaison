// The shop's words for "pay", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

import type { PaymentId } from "../settings";

const fr = {
  cod: { t: "Paiement à la livraison", d: "En espèces (ou par carte si le livreur a un terminal), à la réception." },
  card: { t: "Carte bancaire en ligne", d: "Cartes marocaines, Visa et Mastercard, via CMI." },
  transfer: { t: "Virement bancaire", d: "Le RIB s’affiche après la commande, avec la référence à indiquer." },
  cashplus: { t: "CashPlus", d: "Envoyez le montant depuis une agence CashPlus." },
  wafacash: { t: "Wafacash", d: "Envoyez le montant depuis une agence Wafacash." },
  paypal: { t: "PayPal", d: "Pour les clients à l’étranger, montant converti en euros." },
  showroom: { t: "Au showroom", d: "Espèces ou carte, en passant à l’atelier." },
} as Record<PaymentId, { t: string; d: string }>;

export type PayWords = typeof fr;

const en: PayWords = {
  cod: { t: "Pay on delivery", d: "Cash (or card if the courier has a terminal) when it arrives." },
  card: { t: "Card online", d: "Moroccan cards, Visa and Mastercard, via CMI." },
  transfer: { t: "Bank transfer", d: "Bank details show after ordering, with the reference to use." },
  cashplus: { t: "CashPlus", d: "Send the amount from a CashPlus agency." },
  wafacash: { t: "Wafacash", d: "Send the amount from a Wafacash agency." },
  paypal: { t: "PayPal", d: "For customers abroad, amount converted to euros." },
  showroom: { t: "At the showroom", d: "Cash or card, at the atelier." },
};

export const payWords = { fr, en };

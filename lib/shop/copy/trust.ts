// The shop's words for "trust", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  price: "Prix TTC, sans surprise",
  delivery: "Livré et posé à Oujda, partout au Maroc par transporteur",
  payment: "Paiement à la livraison, par carte, virement ou CashPlus",
  guarantee: (y: number) => `Garantie atelier ${y} ans`,
  callback: (h: number) => `On vous rappelle sous ${h} h pour confirmer`,
  deposit: (p: number) => `Sur mesure : ${p} % d’acompte, le reste à la livraison`,
};

export type TrustWords = typeof fr;

const en: TrustWords = {
  price: "Prices include VAT, no surprises",
  delivery: "Delivered and hung in Oujda, by carrier across Morocco",
  payment: "Pay on delivery, by card, bank transfer or CashPlus",
  guarantee: (y: number) => `${y}-year atelier guarantee`,
  callback: (h: number) => `We call you within ${h} h to confirm`,
  deposit: (p: number) => `Made to measure: ${p}% deposit, the rest on delivery`,
};

export const trustWords = { fr, en };

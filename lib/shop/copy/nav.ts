// The shop's words for "nav", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = { shop: "Catalogue", create: "Créer", photo: "J’ai une photo", atelier: "L’atelier", guide: "Conseil", cart: "Commande", showroom: "Showroom" };

export type NavWords = typeof fr;

const en: NavWords = { shop: "Catalogue", create: "Create", photo: "I have a photo", atelier: "The atelier", guide: "Advice", cart: "Order", showroom: "Showroom" };

export const navWords = { fr, en };

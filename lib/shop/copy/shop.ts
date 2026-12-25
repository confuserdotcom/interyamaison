// The shop's words for "shop", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  title: "Catalogue",
  h1: "Le catalogue",
  lede: "Choisissez le mur, on s’occupe de ce qui va dessus. La plupart des pièces sont faites sur commande, au prix affiché ou sur devis, et livrées partout au Maroc.",
  all: "Tout",
  from: "à partir de",
  room: "Pièce",
  budget: "Budget",
  budgets: [["", "Tous les budgets"], ["0-1000", "Moins de 1 000 DH"], ["1000-2000", "1 000 – 2 000 DH"], ["2000-", "Plus de 2 000 DH"]] as [string, string][],
  tone: "Couleur",
  sort: "Trier",
  sorts: [["low", "Prix croissant"], ["high", "Prix décroissant"]] as [string, string][],
  empty: "Aucune pièce ne correspond. Essayez un autre filtre, ou composez la vôtre.",
  count: (n: number) => (n === 0 ? "Aucune pièce" : `${n} pièce${n > 1 ? "s" : ""}`),
  custom: "Rien ne vous parle ? Composez votre pièce en 3D ou envoyez-nous une photo.",
  customCta: "Créer ma pièce",
  photoCta: "Envoyer une photo",
};

export type ShopWords = typeof fr;

const en: ShopWords = {
  title: "Catalogue",
  h1: "The catalogue",
  lede: "You pick the wall, we take care of what goes on it. Most pieces are made to order, at the price shown or on quote, and we deliver across Morocco.",
  all: "All",
  from: "from",
  room: "Room",
  budget: "Budget",
  budgets: [["", "Any budget"], ["0-1000", "Under 1,000 DH"], ["1000-2000", "1,000 – 2,000 DH"], ["2000-", "Over 2,000 DH"]],
  tone: "Colour",
  sort: "Sort",
  sorts: [["low", "Price, low to high"], ["high", "Price, high to low"]],
  empty: "Nothing matches. Try another filter, or design your own piece.",
  count: (n: number) => (n === 0 ? "No pieces" : `${n} piece${n > 1 ? "s" : ""}`),
  custom: "Nothing quite right? Design your piece in 3D or send us a photo.",
  customCta: "Create my piece",
  photoCta: "Send a photo",
};

export const shopWords = { fr, en };

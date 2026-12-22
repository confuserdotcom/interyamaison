// The shop's words for "studio", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  estimate: "Prix estimé",
  estimateRange: (a: string, b: string) => `entre ${a} et ${b}`,
  estimateNote: "Estimation calculée d’après vos choix. L’atelier confirme le prix final sous 24 h, avant toute fabrication.",
  catalogPrice: "Prix catalogue",
  catalogNote: (name: string) => `Le prix de ${name} dans cette taille. Une autre taille devient une pièce sur mesure, au prix estimé.`,
  backTo: (name: string) => `Retour à ${name}`,
  add: "Ajouter à ma commande",
  order: "Commander cette pièce",
  whatsapp: "En parler sur WhatsApp",
  type: "Type de pièce",
  types: { mirror: "Miroir", neon: "Néon", art: "Tableau", wood: "Bois mural", wallpaper: "Papier peint" },
};

export type StudioWords = typeof fr;

const en: StudioWords = {
  estimate: "Estimated price",
  estimateRange: (a: string, b: string) => `between ${a} and ${b}`,
  estimateNote: "Estimated from your choices. The atelier confirms the final price within 24 h, before making anything.",
  catalogPrice: "Catalogue price",
  catalogNote: (name: string) => `The price of ${name} in this size. Any other size becomes a made-to-measure piece, at an estimated price.`,
  backTo: (name: string) => `Back to ${name}`,
  add: "Add to my order",
  order: "Order this piece",
  whatsapp: "Talk about it on WhatsApp",
  type: "Type of piece",
  types: { mirror: "Mirror", neon: "Neon", art: "Art", wood: "Wood wall", wallpaper: "Wallpaper" },
};

export const studioWords = { fr, en };

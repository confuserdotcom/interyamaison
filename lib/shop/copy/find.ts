// The shop's words for "find", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

// a client who lost the link (CON-297)
const fr = {
  title: "Retrouver ma commande",
  lede: "Entrez le numéro de la commande et le téléphone donné en commandant.",
  ref: "Numéro de commande",
  phone: "Téléphone",
  go: "Voir ma commande",
  going: "Recherche…",
  link: "Retrouver ma commande",
  none: "Aucune commande ne correspond à ce numéro et à ce téléphone. Vérifiez-les, ou écrivez-nous sur WhatsApp : on la retrouve avec votre nom.",
  rate: "Trop d’essais depuis cette connexion. Réessayez dans une heure, ou écrivez-nous sur WhatsApp.",
};

export type FindWords = typeof fr;

// a client who lost the link (CON-297)
const en: FindWords = {
  title: "Find my order",
  lede: "Enter the order number and the phone you gave when ordering.",
  ref: "Order number",
  phone: "Phone",
  go: "See my order",
  going: "Looking…",
  link: "Find my order",
  none: "No order matches this number and phone. Check them, or write to us on WhatsApp: we can find it with your name.",
  rate: "Too many tries from this connection. Try again in an hour, or write to us on WhatsApp.",
};

export const findWords = { fr, en };

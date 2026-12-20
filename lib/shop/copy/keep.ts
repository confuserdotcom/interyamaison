// The shop's words for "keep", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

// the order's own link (CON-297)
const fr = {
  title: "Le lien de votre commande",
  why: "Gardez-le : il montre où en est votre commande, sans compte ni mot de passe.",
  mailed: "Il est aussi dans l’e-mail qu’on vient de vous envoyer.",
  copy: "Copier le lien",
  whatsapp: "Me l’envoyer sur WhatsApp",
  copied: "Lien copié.",
  byHand: "La copie n’a pas marché : appuyez sur le lien ci-dessus pour le sélectionner.",
  message: (ref: string) => `Ma commande Interya ${ref} :`,
};

export type KeepWords = typeof fr;

// the order's own link (CON-297)
const en: KeepWords = {
  title: "Your order’s link",
  why: "Keep it: it shows where your order stands, with no account or password.",
  mailed: "It is also in the email we just sent you.",
  copy: "Copy the link",
  whatsapp: "Send it to me on WhatsApp",
  copied: "Link copied.",
  byHand: "Copying did not work: press the link above to select it.",
  message: (ref: string) => `My Interya order ${ref}:`,
};

export const keepWords = { fr, en };

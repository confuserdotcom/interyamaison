// The shop's words for "done", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  title: "Merci, votre commande est enregistrée",
  ref: "Votre numéro de commande",
  next: "La suite",
  steps: (h: number) => [
    `On vous appelle sous ${h} h (aux heures d’ouverture) pour confirmer les détails et la date de livraison.`,
    "Pour une pièce sur mesure, on vous envoie l’aperçu final et le prix confirmé avant de lancer la fabrication.",
    "On livre, on pose à Oujda, et vous payez le reste à la livraison.",
  ],
  whatsapp: "Confirmer sur WhatsApp",
  whatsappWhy: "Le plus rapide : envoyez-nous ce message, on vous répond tout de suite.",
  notStored: "Votre commande n’a pas pu être enregistrée automatiquement. Envoyez-la sur WhatsApp pour qu’on la reçoive.",
  payNow: "Payer maintenant",
  payTitle: "Comment payer",
  another: "Ajouter une autre pièce",
  printable: "Gardez ce numéro : il suffit de le donner au téléphone.",
  open3d: "Voir en 3D",
};

export type DoneWords = typeof fr;

const en: DoneWords = {
  title: "Thank you, your order is in",
  ref: "Your order number",
  next: "What happens next",
  steps: (h: number) => [
    `We call you within ${h} h (during opening hours) to confirm the details and the delivery date.`,
    "For a made-to-measure piece, we send the final preview and confirmed price before we start.",
    "We deliver, hang it in Oujda, and you pay the rest on delivery.",
  ],
  whatsapp: "Confirm on WhatsApp",
  whatsappWhy: "Fastest: send us this message and we reply right away.",
  notStored: "Your order could not be saved automatically. Send it on WhatsApp so we receive it.",
  payNow: "Pay now",
  payTitle: "How to pay",
  another: "Add another piece",
  printable: "Keep this number: just give it on the phone.",
  open3d: "See it in 3D",
};

export const doneWords = { fr, en };

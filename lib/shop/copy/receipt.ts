// The shop's words for "receipt", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

// the proof of a transfer, CashPlus or Wafacash (CON-298)
const fr = {
  add: "Ajouter le reçu",
  sending: "Envoi…",
  hint: "Photo, capture d’écran ou PDF, 10 Mo au plus.",
  waiting: "Reçu bien arrivé, on le vérifie.",
  waitingWhy: "Dès que l’argent est sur notre compte, cette page l’indique. Vous n’avez rien d’autre à faire.",
  confirmed: "Votre dernier paiement est confirmé. Merci !",
  refused: "Ce reçu n’a pas pu être accepté :",
  again: "Vous pouvez en envoyer un autre, ou nous écrire sur WhatsApp.",
  errors: {
    invalid: "Ce fichier ne convient pas. Envoyez une photo, une capture d’écran ou un PDF de 10 Mo au plus.",
    rate: "Trop d’essais depuis cette connexion. Réessayez dans une heure, ou envoyez-nous le reçu sur WhatsApp.",
    waiting: "Un reçu est déjà en cours de vérification.",
    closed: "Cette commande n’attend plus de reçu. Rechargez la page.",
    failed: "L’envoi n’a pas abouti. Réessayez, ou envoyez-nous le reçu sur WhatsApp.",
  },
};

export type ReceiptWords = typeof fr;

// the proof of a transfer, CashPlus or Wafacash (CON-298)
const en: ReceiptWords = {
  add: "Add the receipt",
  sending: "Sending…",
  hint: "Photo, screenshot or PDF, 10 MB at most.",
  waiting: "Receipt received, we are checking it.",
  waitingWhy: "As soon as the money reaches us, this page says so. There is nothing else to do.",
  confirmed: "Your last payment is confirmed. Thank you!",
  refused: "We could not accept this receipt:",
  again: "You can send another one, or write to us on WhatsApp.",
  errors: {
    invalid: "This file will not do. Send a photo, a screenshot or a PDF of 10 MB at most.",
    rate: "Too many tries from this connection. Try again in an hour, or send us the receipt on WhatsApp.",
    waiting: "A receipt is already being checked.",
    closed: "This order no longer needs a receipt. Reload the page.",
    failed: "It did not go through. Try again, or send us the receipt on WhatsApp.",
  },
};

export const receiptWords = { fr, en };

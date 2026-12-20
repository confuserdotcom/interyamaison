// The shop's words for "payInfo", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  amount: "Montant à envoyer",
  ref: "Référence à indiquer",
  holder: "Titulaire",
  bank: "Banque",
  rib: "RIB",
  iban: "IBAN",
  swift: "SWIFT",
  receiver: "Bénéficiaire",
  city: "Ville",
  guide: (way: string) => `Comment faire, étape par étape : ${way}`,
  detailsSoon: "On vous envoie les coordonnées de paiement par WhatsApp, avec votre numéro de commande. N’envoyez rien avant.",
  cardSoon: "Le paiement par carte en ligne sera activé dès que le compte CMI de l’atelier est ouvert. En attendant, on vous envoie un lien de paiement par WhatsApp.",
  paypalSoon: "On vous envoie le lien PayPal par WhatsApp.",
  showroom: "Passez au showroom avec votre numéro de commande.",
  cod: "Préparez le montant pour la livraison.",
  // what the amount is for (CON-221): never the deposit again once it is paid
  stage: { deposit: "acompte", balance: "reste à payer", full: "total", paid: "" },
  paidAll: "Cette commande est payée. Merci !",
  // back from CMI's card page (CON-225): "received" only once the bank's confirmation is recorded
  back: {
    received: "Paiement reçu",
    receivedNext: "Merci ! La banque a confirmé votre paiement. On vous appelle pour la suite.",
    confirming: "Confirmation de votre paiement…",
    confirmingWhy: "La banque nous envoie sa confirmation, cela prend quelques secondes. Ne fermez pas cette page et ne payez pas une deuxième fois.",
    late: "La confirmation prend plus de temps que prévu",
    lateWhy: "Ne payez pas une deuxième fois. Dès que la banque confirme, votre paiement apparaît sur cette page. En cas de doute, écrivez-nous.",
    ask: "Nous demander sur WhatsApp",
    failed: "Le paiement n’a pas abouti",
    failedWhy: "Rien n’a été débité et votre commande est bien gardée. Vous pouvez réessayer, ou payer autrement.",
    otherWay: "Payer autrement, sur WhatsApp",
    retry: "Réessayer",
    restLater: "Le reste se règle à la livraison.",
  },
  // the card button (CON-213): the payment page is prepared when the client presses it
  cardGoing: "Ouverture de la page de paiement sécurisée…",
  cardContinue: "Continuer vers le paiement",
  cardError: {
    rate: "Trop d’essais depuis cette connexion. Réessayez dans une heure, ou écrivez-nous sur WhatsApp.",
    gone: "Cette commande n’a plus rien à payer en ligne. Rechargez la page.",
    off: "Le paiement par carte n’est pas disponible pour le moment. On vous envoie un lien de paiement par WhatsApp.",
  },
  // shown instead of the order when one connection opens too many order pages (CON-213)
  rateLimited: "Trop de pages de commande ouvertes depuis cette connexion. Réessayez dans une heure, ou écrivez-nous sur WhatsApp.",
};

export type PayInfoWords = typeof fr;

const en: PayInfoWords = {
  amount: "Amount to send",
  ref: "Reference to give",
  holder: "Account holder",
  bank: "Bank",
  rib: "RIB",
  iban: "IBAN",
  swift: "SWIFT",
  receiver: "Receiver",
  city: "City",
  guide: (way: string) => `How to do it, step by step: ${way}`,
  detailsSoon: "We send you the payment details on WhatsApp, with your order number. Please do not send anything before that.",
  cardSoon: "Online card payment goes live once the atelier’s CMI account is open. Until then we send you a payment link on WhatsApp.",
  paypalSoon: "We send you the PayPal link on WhatsApp.",
  showroom: "Come to the showroom with your order number.",
  cod: "Have the amount ready for delivery.",
  stage: { deposit: "deposit", balance: "left to pay", full: "total", paid: "" },
  paidAll: "This order is paid. Thank you!",
  back: {
    received: "Payment received",
    receivedNext: "Thank you! The bank has confirmed your payment. We will call you about what comes next.",
    confirming: "Confirming your payment…",
    confirmingWhy: "The bank is sending us its confirmation, it takes a few seconds. Keep this page open and do not pay a second time.",
    late: "The confirmation is taking longer than usual",
    lateWhy: "Do not pay a second time. As soon as the bank confirms, your payment shows on this page. If in doubt, write to us.",
    ask: "Ask us on WhatsApp",
    failed: "The payment did not go through",
    failedWhy: "Nothing was charged and your order is kept. You can try again, or pay another way.",
    otherWay: "Pay another way, on WhatsApp",
    retry: "Try again",
    restLater: "The rest is paid on delivery.",
  },
  cardGoing: "Opening the secure payment page…",
  cardContinue: "Continue to payment",
  cardError: {
    rate: "Too many tries from this connection. Try again in an hour, or write to us on WhatsApp.",
    gone: "This order has nothing left to pay online. Reload the page.",
    off: "Card payment is not available right now. We send you a payment link on WhatsApp.",
  },
  rateLimited: "Too many order pages opened from this connection. Try again in an hour, or write to us on WhatsApp.",
};

export const payInfoWords = { fr, en };

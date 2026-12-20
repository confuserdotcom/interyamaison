// The shop's words for "cart", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  title: "Ma commande",
  empty: "Votre commande est vide.",
  emptyCta: "Voir le catalogue",
  remove: "Retirer",
  removed: (what: string) => `${what} : retiré de la commande.`,
  undo: "Annuler",
  gone: "Plus disponible",
  goneNote: (n: number) => (n > 1 ? `${n} articles ne sont plus proposés tels quels. Retirez-les pour passer la commande.` : "Un article n’est plus proposé tel quel. Retirez-le pour passer la commande."),
  goneShow: "Voir l’article à retirer",
  unreadable: "Nous n’arrivons pas à vérifier les prix pour le moment. Votre commande est gardée : réessayez dans un instant, ou écrivez-nous sur WhatsApp.",
  retry: "Réessayer",
  estimate: "estimation",
  estimateNote: "Prix estimé d’après vos choix. L’atelier confirme le prix final avant fabrication : vous ne payez rien avant.",
  subtotal: "Sous-total",
  delivery: "Livraison",
  total: "Total",
  deposit: "Acompte avant fabrication",
  balance: "Reste à payer à la livraison",
  checkout: "Passer la commande",
  continue: "Continuer mes achats",
  /** home: the Oujda price, already written; from: the cheapest area beyond it */
  deliveryFrom: (home: string, from: string) => `${home} à Oujda, dès ${from} ailleurs au Maroc`,
  emptyWays: "Choisissez une pièce au catalogue, dessinez la vôtre en 3D, ou envoyez-nous une photo.",
  emptyCreate: "Créer en 3D",
  emptyPhoto: "J’ai une photo",
  free: "offerte",
  quoted: "sur devis",
  /** the part of the delivery large pieces add (CON-299) */
  large: (over: number, n: string) => `Dont ${n} pour une pièce de plus de ${over} cm, livrée à deux ou en caisse.`,
};

export type CartWords = typeof fr;

const en: CartWords = {
  title: "My order",
  empty: "Your order is empty.",
  emptyCta: "Browse the shop",
  remove: "Remove",
  removed: (what: string) => `${what}: removed from the order.`,
  undo: "Undo",
  gone: "No longer available",
  goneNote: (n: number) => (n > 1 ? `${n} items are no longer sold as you chose them. Remove them to place your order.` : "One item is no longer sold as you chose it. Remove it to place your order."),
  goneShow: "Show the item to remove",
  unreadable: "We cannot check prices right now. Your order is kept: try again in a moment, or write to us on WhatsApp.",
  retry: "Try again",
  estimate: "estimate",
  estimateNote: "Estimated from your choices. The atelier confirms the final price before making it: you pay nothing before that.",
  subtotal: "Subtotal",
  delivery: "Delivery",
  total: "Total",
  deposit: "Deposit before production",
  balance: "Left to pay on delivery",
  checkout: "Checkout",
  continue: "Keep shopping",
  /** home: the Oujda price, already written; from: the cheapest area beyond it */
  deliveryFrom: (home: string, from: string) => `${home} in Oujda, from ${from} elsewhere in Morocco`,
  emptyWays: "Pick a piece from the shop, design your own in 3D, or send us a photo.",
  emptyCreate: "Design in 3D",
  emptyPhoto: "I have a photo",
  free: "free",
  /** the part of the delivery large pieces add (CON-299) */
  large: (over: number, n: string) => `Including ${n} for a piece over ${over} cm, delivered by two people or in a crate.`,
  quoted: "quoted",
};

export const cartWords = { fr, en };

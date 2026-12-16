import { type T, frT } from "@/lib/admin/i18n/core";

/** French words for quotes, orders and payments, and the database's refusals in plain words */
export const QUOTE_STATUS = {
  draft: "Brouillon",
  sent: "Envoyé",
  accepted: "Accepté",
  declined: "Refusé",
  superseded: "Remplacé",
} as const;
export type QuoteStatus = keyof typeof QUOTE_STATUS;
export const quotePill = (s: QuoteStatus) =>
  s === "draft" ? "pill pill-brass" : s === "accepted" ? "pill pill-ok" : s === "declined" ? "pill pill-bad" : "pill";

export const LINE_KIND = { item: "Article", delivery: "Livraison", install: "Pose", other: "Autre" } as const;
export type LineKind = keyof typeof LINE_KIND;
export const isLineKind = (x: unknown): x is LineKind => typeof x === "string" && Object.hasOwn(LINE_KIND, x);

export const ORDER_STATUS = {
  confirmed: "Confirmée",
  in_production: "En fabrication",
  ready: "Prête",
  out_for_delivery: "En livraison",
  delivered: "Livrée",
  done: "Terminée",
  on_hold: "En attente",
  cancelled: "Annulée",
} as const;
export type OrderStatus = keyof typeof ORDER_STATUS;
export const orderPill = (s: OrderStatus) =>
  s === "cancelled" ? "pill pill-bad" : s === "delivered" || s === "done" ? "pill pill-ok" : s === "confirmed" ? "pill pill-brass" : "pill";
/** what the team picks from; cancelling is the manager's own form */
export const ORDER_STEPS = (Object.keys(ORDER_STATUS) as OrderStatus[]).filter((s) => s !== "cancelled");
export const isOrderStep = (x: unknown): x is OrderStatus => typeof x === "string" && (ORDER_STEPS as string[]).includes(x);

export const QUOTE_TABS = {
  open: { label: "En cours", statuses: ["draft", "sent"] },
  accepted: { label: "Acceptés", statuses: ["accepted"] },
  closed: { label: "Refusés ou remplacés", statuses: ["declined", "superseded"] },
} as const satisfies Record<string, { label: string; statuses: readonly QuoteStatus[] }>;
export type QuoteTab = keyof typeof QUOTE_TABS;
export const isQuoteTab = (x: unknown): x is QuoteTab => typeof x === "string" && Object.hasOwn(QUOTE_TABS, x);

export const PAY_KIND = { deposit: "Acompte", balance: "Solde", other: "Autre versement", refund: "Remboursement" } as const;
export type PayKind = keyof typeof PAY_KIND;
export const PAY_METHOD = {
  transfer: "Virement",
  cash: "Espèces",
  card_terminal: "Carte (terminal)",
  cheque: "Chèque",
  cod: "Contre-remboursement (coursier)",
  cmi: "Carte en ligne (CMI)",
} as const;
export type PayMethod = keyof typeof PAY_METHOD;

export const DEPOSIT_OUTCOME = { kept: "Gardé par l'atelier", refunded: "Remboursé", credit: "Avoir pour une prochaine commande" } as const;
export type DepositOutcome = keyof typeof DEPOSIT_OUTCOME;

export const CHANNEL = { whatsapp: "WhatsApp", email: "e-mail", other: "en main propre ou autrement" } as const;
export type Channel = keyof typeof CHANNEL;

/**
 * A refusal raised by a database function, in words for the person who
 * tapped. `detail` carries an amount in centimes where one helps.
 */
export function refusal(e: { message?: string; code?: string } | null | undefined, fmt: (c: number) => string, detail?: string, t: T = frT): string {
  const amount = detail && /^-?\d+$/.test(detail) ? fmt(Number(detail)) : null;
  switch (e?.message) {
    case "stale": return t("Quelqu'un vient de modifier cette fiche. Rechargez la page, puis refaites votre changement.");
    case "not_draft": return t("Ce devis a déjà été envoyé : faites-en une nouvelle version pour le changer.");
    case "not_sent": return t("Ce devis n'est pas en attente de réponse du client.");
    case "not_revisable": return t("Seul un devis envoyé ou refusé peut avoir une nouvelle version.");
    case "empty_quote": return t("Le devis est vide : ajoutez au moins une ligne avec un prix.");
    case "expired": return t("La date de validité est passée : changez-la avant d'envoyer.");
    case "discount_manager": return t("Seul le gérant peut accorder ou changer une remise.");
    case "manager_only": return t("Seul le gérant peut faire cela.");
    case "cancel_manager": return t("Seul le gérant peut annuler une commande, depuis « Annuler la commande ».");
    case "over_left": return amount ? t("C'est plus que ce qui reste à payer ({amount}).", { amount }) : t("C'est plus que ce qui reste à payer.");
    case "over_paid": return amount ? t("On ne peut pas rembourser plus que ce qui a été payé ({amount}).", { amount }) : t("On ne peut pas rembourser plus que ce qui a été payé.");
    case "below_paid": return amount ? t("Le prix ne peut pas être plus bas que ce qui est déjà payé ({amount}).", { amount }) : t("Le prix ne peut pas être plus bas que ce qui est déjà payé.");
    case "future_date": return t("La date est dans le futur.");
    case "bad_amount": return t("Le montant n'est pas valable.");
    case "bad_method": return t("Ce moyen de paiement ne se saisit pas à la main.");
    case "order_cancelled": return t("Cette commande est annulée.");
    case "converted": return t("Cette commande est devenue une commande atelier : notez le paiement là-bas.");
    case "reason_needed": return t("Écrivez la raison : elle reste dans l'historique.");
    case "outcome_needed": return t("Le client a déjà payé : dites ce que devient cet argent.");
    case "too_many_lines": return t("50 lignes au plus par devis.");
    case "no_steps": return t("Gardez au moins une étape pour ce miroir.");
    case "no_courier": return t("Écrivez le nom du coursier (Amana, CTM…).");
    case "item_taken": return t("Un de ces miroirs part déjà dans une autre livraison.");
    case "nothing_to_deliver": return t("Tous les miroirs de cette commande ont déjà une livraison.");
    case "delivery_closed": return t("Cette livraison est terminée ou annulée : elle ne change plus.");
    case "bad_move": return t("Cette livraison a déjà changé d'étape. Rechargez la page.");
    case "order_on_hold": return t("La commande est en attente : remettez-la en route avant de livrer.");
    case "bad_signature": return t("La signature n'est pas arrivée. Faites-la signer à nouveau.");
    case "bad_date": return t("Cette date n'est pas valable.");
    case "bad_delivery": return t("Un champ de la livraison n'est pas valable.");
    case "not_found": return t("Cette fiche n'existe plus.");
    case "forbidden": return t("Vous n'avez pas accès à cette action.");
  }
  if (e?.code === "23514") return t("Une ligne n'est pas valable : vérifiez les quantités, les prix et les remises.");
  return t("Le changement n'a pas été enregistré. Réessayez.");
}

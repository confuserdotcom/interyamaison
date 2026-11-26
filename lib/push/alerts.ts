export const ALERTS = {
  new_request: { label: "Nouvelle demande", group: "Demandes" },
  whatsapp_in: { label: "Message WhatsApp d'un client", group: "Demandes" },
  unanswered: { label: "Demande sans réponse", group: "Demandes" },
  review_new: { label: "Nouvel avis client", group: "Commandes" },
  late_orders: { label: "Commandes en retard", group: "Commandes" },
  balance_due: { label: "Solde à encaisser", group: "Commandes" },
  morning_brief: { label: "Le point du matin", group: "Résumés" },
  weekly_summary: { label: "Résumé de la semaine", group: "Résumés" },
} as const;
export type Alert = keyof typeof ALERTS;
export const isAlert = (x: unknown): x is Alert => typeof x === "string" && Object.hasOwn(ALERTS, x);

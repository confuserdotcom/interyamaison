import { fr } from "@/lib/admin/i18n/core";
export const ALERTS = {
  new_request: { label: fr("Nouvelle demande"), group: fr("Demandes") },
  whatsapp_in: { label: fr("Message WhatsApp d'un client"), group: fr("Demandes") },
  unanswered: { label: fr("Demande sans réponse"), group: fr("Demandes") },
  review_new: { label: fr("Nouvel avis client"), group: fr("Commandes") },
  late_orders: { label: fr("Commandes en retard"), group: fr("Commandes") },
  balance_due: { label: fr("Solde à encaisser"), group: fr("Commandes") },
  morning_brief: { label: fr("Le point du matin"), group: fr("Résumés") },
  weekly_summary: { label: fr("Résumé de la semaine"), group: fr("Résumés") },
  assistant_cost: { label: fr("Coût de l'assistant"), group: fr("Résumés") },
} as const;
export type Alert = keyof typeof ALERTS;
export const isAlert = (x: unknown): x is Alert => typeof x === "string" && Object.hasOwn(ALERTS, x);

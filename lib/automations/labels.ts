import { fr } from "@/lib/admin/i18n/core";
/** the jobs as the manager reads them in Réglages, with the range their timing may take */
export const AUTOMATIONS = {
  auto_reply: { title: fr("Confirmation au client"), text: fr("Chaque demande reçue avec une adresse e-mail reçoit tout de suite un e-mail qui confirme sa réception."), unit: null },
  unanswered: { title: fr("Demande sans réponse"), text: fr("L'atelier reçoit un e-mail pour les demandes restées sans réponse."), unit: { label: fr("Après"), suffix: fr("heures"), min: 1, max: 168 } },
  quote_followup: { title: fr("Relance de devis"), text: fr("Le client qui n'a pas répondu à un devis reçoit un e-mail avec son lien. Sans e-mail, le devis s'affiche dans « Devis à relancer » sur l'accueil, pour une relance WhatsApp."), unit: { label: fr("Après"), suffix: fr("jours"), min: 1, max: 60 } },
  late_orders: { title: fr("Commandes en retard"), text: fr("Chaque matin, l'atelier reçoit la liste des commandes qui ont dépassé leur date."), unit: { label: fr("À partir de"), suffix: "h", min: 5, max: 20 } },
  balance_due: { title: fr("Solde à encaisser"), text: fr("L'atelier est prévenu quand une commande livrée n'est pas payée en entier."), unit: { label: fr("Après la livraison,"), suffix: fr("jours"), min: 1, max: 60 } },
  review_request: { title: fr("Demande d'avis"), text: fr("Après la livraison, le client est invité à laisser un avis, avec une photo s'il le souhaite, sur son lien. L'envoi automatique reste coupé tant que vous n'avez pas dit oui : en attendant, « Avis à demander » liste les commandes, et la page de chaque commande propose un message WhatsApp tout prêt. Les avis attendent votre accord avant d'aller sur le site."), unit: { label: fr("Après la livraison,"), suffix: fr("jours"), min: 1, max: 60 } },
  balance_reminder: { title: fr("Rappel de solde au client"), text: fr("Une commande livrée n'est pas payée en entier : le client reçoit le montant qui reste et son lien, puis un second rappel 7 jours plus tard, et plus rien ensuite. Par WhatsApp quand c'est gratuit, sinon par e-mail ; sinon le rappel s'affiche dans « Rappels à envoyer » sur l'accueil."), unit: { label: fr("Après la livraison,"), suffix: fr("jours"), min: 1, max: 60 } },
  delivery_reminder: { title: fr("Rappel de livraison"), text: fr("La veille d'une livraison en camion, le client reçoit le jour, le créneau et ce qui reste à régler. Une livraison déplacée est rappelée à nouveau."), unit: { label: fr("La veille, à partir de"), suffix: "h", min: 8, max: 20 } },
  visit_reminder: { title: fr("Rappel de rendez-vous"), text: fr("La veille d'une prise de mesures ou d'une visite au showroom, le client reçoit le jour et l'heure. Un rendez-vous déplacé est rappelé à nouveau."), unit: { label: fr("La veille, à partir de"), suffix: "h", min: 8, max: 20 } },
  wa_templates: { title: fr("Modèles WhatsApp payants"), text: fr("Éteint, rien n'est payant : WhatsApp ne part que dans les 24 h qui suivent un message du client, sinon par e-mail ou par le bouton WhatsApp. Allumé, les messages hors de ces 24 h partent en modèles approuvés par Meta, à quelques centimes chacun."), unit: null },
  weekly_summary: { title: fr("Résumé de la semaine"), text: fr("Le lundi matin, l'atelier reçoit les chiffres de la semaine passée : demandes, devis, commandes, encaissements."), unit: { label: fr("Le lundi à partir de"), suffix: "h", min: 5, max: 20 } },
  morning_brief: { title: fr("Le point du matin"), text: fr("Chaque matin, sur le téléphone de chacun : visites et livraisons du jour, demandes sans réponse, commandes en retard (et, pour le gérant, ce qui reste à encaisser et les avis à lire). Rien n'est envoyé un jour sans rien à signaler. Chacun l'active ou non dans ses notifications."), unit: { label: fr("À partir de"), suffix: "h", min: 5, max: 20 } },
  assistant_cost: { title: fr("Coût de l'assistant"), text: fr("Le propriétaire est prévenu sur son téléphone quand le budget du mois est dépensé à 80 %, quand une tâche coûte plus de 3 fois le prix habituel, ou quand l'assistant relit trop peu à prix réduit. Une seule fois pour chaque alerte."), unit: null },
} as const;
export type AutomationId = keyof typeof AUTOMATIONS;
export const isAutomation = (x: unknown): x is AutomationId => typeof x === "string" && Object.hasOwn(AUTOMATIONS, x);

/** the timing a form sends, checked against the job's range; null when it does not fit */
export function readWait(id: AutomationId, raw: FormDataEntryValue | null): number | null {
  const u = AUTOMATIONS[id].unit;
  if (!u) return 0;
  const n = Number(String(raw ?? "").trim());
  return Number.isInteger(n) && n >= u.min && n <= u.max ? n : null;
}

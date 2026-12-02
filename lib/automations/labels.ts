/** the jobs as the manager reads them in Réglages, with the range their timing may take */
export const AUTOMATIONS = {
  auto_reply: { title: "Confirmation au client", text: "Chaque demande reçue avec une adresse e-mail reçoit tout de suite un e-mail qui confirme sa réception.", unit: null },
  unanswered: { title: "Demande sans réponse", text: "L'atelier reçoit un e-mail pour les demandes restées sans réponse.", unit: { label: "Après", suffix: "heures", min: 1, max: 168 } },
  quote_followup: { title: "Relance de devis", text: "Le client qui n'a pas répondu à un devis reçoit un e-mail avec son lien. Sans e-mail, le devis s'affiche dans « Devis à relancer » sur l'accueil, pour une relance WhatsApp.", unit: { label: "Après", suffix: "jours", min: 1, max: 60 } },
  late_orders: { title: "Commandes en retard", text: "Chaque matin, l'atelier reçoit la liste des commandes qui ont dépassé leur date.", unit: { label: "À partir de", suffix: "h", min: 5, max: 20 } },
  balance_due: { title: "Solde à encaisser", text: "L'atelier est prévenu quand une commande livrée n'est pas payée en entier.", unit: { label: "Après la livraison,", suffix: "jours", min: 1, max: 60 } },
  review_request: { title: "Demande d'avis", text: "Après la livraison, le client reçoit un e-mail qui l'invite à laisser un avis sur son lien. Sans e-mail, la page de la commande propose un message WhatsApp tout prêt. Les avis attendent votre accord avant d'aller sur le site.", unit: { label: "Après la livraison,", suffix: "jours", min: 1, max: 60 } },
  balance_reminder: { title: "Rappel de solde au client", text: "Une commande livrée n'est pas payée en entier : le client reçoit le montant qui reste et son lien, puis un second rappel 7 jours plus tard, et plus rien ensuite. Par WhatsApp quand c'est gratuit, sinon par e-mail ; sinon le rappel s'affiche dans « Rappels à envoyer » sur l'accueil.", unit: { label: "Après la livraison,", suffix: "jours", min: 1, max: 60 } },
  delivery_reminder: { title: "Rappel de livraison", text: "La veille d'une livraison en camion, le client reçoit le jour, le créneau et ce qui reste à régler. Une livraison déplacée est rappelée à nouveau.", unit: { label: "La veille, à partir de", suffix: "h", min: 8, max: 20 } },
  visit_reminder: { title: "Rappel de rendez-vous", text: "La veille d'une prise de mesures ou d'une visite au showroom, le client reçoit le jour et l'heure. Un rendez-vous déplacé est rappelé à nouveau.", unit: { label: "La veille, à partir de", suffix: "h", min: 8, max: 20 } },
  wa_templates: { title: "Modèles WhatsApp payants", text: "Éteint, rien n'est payant : WhatsApp ne part que dans les 24 h qui suivent un message du client, sinon par e-mail ou par le bouton WhatsApp. Allumé, les messages hors de ces 24 h partent en modèles approuvés par Meta, à quelques centimes chacun.", unit: null },
  weekly_summary: { title: "Résumé de la semaine", text: "Le lundi matin, l'atelier reçoit les chiffres de la semaine passée : demandes, devis, commandes, encaissements.", unit: { label: "Le lundi à partir de", suffix: "h", min: 5, max: 20 } },
  morning_brief: { title: "Le point du matin", text: "Chaque matin, sur le téléphone de chacun : visites et livraisons du jour, demandes sans réponse, commandes en retard (et, pour le gérant, ce qui reste à encaisser et les avis à lire). Rien n'est envoyé un jour sans rien à signaler. Chacun l'active ou non dans ses notifications.", unit: { label: "À partir de", suffix: "h", min: 5, max: 20 } },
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

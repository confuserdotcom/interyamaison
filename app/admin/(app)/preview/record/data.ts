/** made-up order for the preview only: no real name, number or amount */
export const STEPS = ["confirmed", "making", "ready", "delivered"] as const;
export type Step = (typeof STEPS)[number];
export const OWNERS = ["none", "a", "b"] as const;
/** how the pretend server answers */
export const ANSWERS = ["ok", "refuse", "slow"] as const;
export type Answer = (typeof ANSWERS)[number];

export const FACTS: { step: Step; owner: (typeof OWNERS)[number]; promised: string; place: string } = { step: "confirmed", owner: "a", promised: "2026-12-18", place: "" };
export const NEXT: Record<Step, Step> = { confirmed: "making", making: "ready", ready: "delivered", delivered: "confirmed" };

const fr = {
  back: "Commandes",
  title: "C-0000-0001 · Client A. Démo",
  steps: { confirmed: "Confirmée", making: "En fabrication", ready: "Prête", delivered: "Livrée" } as Record<Step, string>,
  primary: { confirmed: "Lancer la fabrication", making: "Marquer prête", ready: "Marquer livrée", delivered: "Recommencer l'essai" } as Record<Step, string>,
  write: "Écrire",
  print: "Imprimer la fiche",
  duplicate: "Dupliquer la commande",
  status: "Statut",
  owner: "Responsable",
  owners: { none: "Personne", a: "Personne A. Démo", b: "Personne B. Démo" },
  promised: "Promis le",
  place: "Lieu de pose",
  amount: "Montant · payé",
  money: "6 400 MAD · 3 200 MAD",
  client: "Client",
  clientName: "Client A. Démo",
  tracking: "Lien de suivi",
  trackingOpen: "Ouvrir le suivi",
  tryTitle: "Essayer l'enregistrement",
  tryHint: "Données inventées, rien n'est enregistré. Choisissez la réponse du serveur, puis changez un champ de la fiche.",
  answer: "Réponse du serveur",
  answers: { ok: "Accepte", refuse: "Refuse", slow: "Répond en 2 s" } as Record<Answer, string>,
  refusal: "Il reste une étape de fabrication à finir.",
  lines: "Articles",
  items: [
    { name: "Miroir arche 120 × 80 cm, laiton brossé", price: "4 900 MAD" },
    { name: "Pose à domicile", price: "1 500 MAD" },
  ],
  log: "Historique",
  events: [
    { what: "Commande confirmée", when: "12 déc., 10:20" },
    { what: "Acompte reçu", when: "12 déc., 10:05" },
    { what: "Devis accepté par le client", when: "11 déc., 18:42" },
    { what: "Devis envoyé", when: "10 déc., 09:15" },
    { what: "Demande reçue du studio 3D", when: "9 déc., 21:30" },
  ],
};

const en: typeof fr = {
  back: "Orders",
  title: "C-0000-0001 · Client A. Demo",
  steps: { confirmed: "Confirmed", making: "In production", ready: "Ready", delivered: "Delivered" },
  primary: { confirmed: "Start production", making: "Mark as ready", ready: "Mark as delivered", delivered: "Start the trial again" },
  write: "Message",
  print: "Print the record",
  duplicate: "Duplicate the order",
  status: "Status",
  owner: "Owner",
  owners: { none: "Nobody", a: "Person A. Demo", b: "Person B. Demo" },
  promised: "Promised for",
  place: "Fitting place",
  amount: "Amount · paid",
  money: "6,400 MAD · 3,200 MAD",
  client: "Client",
  clientName: "Client A. Demo",
  tracking: "Tracking link",
  trackingOpen: "Open tracking",
  tryTitle: "Try saving",
  tryHint: "Made-up data, nothing is saved. Choose how the server answers, then change a field of the record.",
  answer: "Server's answer",
  answers: { ok: "Accepts", refuse: "Refuses", slow: "Answers in 2 s" },
  refusal: "One production step is not finished.",
  lines: "Items",
  items: [
    { name: "Arch mirror 120 × 80 cm, brushed brass", price: "4,900 MAD" },
    { name: "Fitting at home", price: "1,500 MAD" },
  ],
  log: "History",
  events: [
    { what: "Order confirmed", when: "12 Dec, 10:20" },
    { what: "Deposit received", when: "12 Dec, 10:05" },
    { what: "Quote accepted by the client", when: "11 Dec, 18:42" },
    { what: "Quote sent", when: "10 Dec, 09:15" },
    { what: "Request received from the 3D studio", when: "9 Dec, 21:30" },
  ],
};

export const TEXT = { fr, en };

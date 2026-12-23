import type { HelpArticle } from "./articles";

/**
 * The owner's guide to the assistant (CON-343), an article of the help like the others.
 *
 * It says only what the assistant does TODAY: it reads, and changes nothing. Whoever gives it
 * something new edits this file in the same pull request: a new line or a new section, and
 * the lines that stop being true. CON-337 (changes): `today`, `tap`, `undo`, `never`. CON-338
 * (prices): `today`, `tap`. CON-339 (photos): `today`, `data`. The privacy page says part of the
 * same (`assistantFor` in lib/legal.ts), and docs/security/assistant.md has the full list of what
 * is sent.
 */
export const ASSISTANT_GUIDE: HelpArticle = {
  id: "assistant",
  topic: "start",
  title: { fr: "Demander à l'assistant", en: "Ask the assistant" },
  summary: {
    fr: "Posez une question sur l'atelier avec vos mots. L'assistant cherche dans l'admin et montre les fiches. Il ne change rien.",
    en: "Ask a question about the workshop in your own words. The assistant looks in the admin and shows the records. It changes nothing.",
  },
  steps: [
    { fr: "Quand il est activé pour vous, le bouton «Assistant» est en haut de chaque page. Au clavier : Ctrl J (⌘ J sur Mac).", en: "When it is on for you, the “Assistant” button is at the top of every page. On a keyboard: Ctrl J (⌘ J on a Mac)." },
    { fr: "Écrivez votre question comme à un collègue, puis «Envoyer». «Arrêter» coupe une réponse trop longue.", en: "Write your question as you would to a colleague, then “Send”. “Stop” cuts an answer that takes too long." },
    { fr: "Les fiches trouvées s'affichent sous la réponse. Touchez-en une pour l'ouvrir.", en: "The records it found show under the answer. Tap one to open it." },
    { fr: "Pour un autre sujet, touchez «Nouvelle conversation» : les questions suivantes coûtent moins. Les anciennes conversations restent dans «Conversations passées».", en: "For another subject, tap “New conversation”: the next questions cost less. Old conversations stay in “Past conversations”." },
  ],
  sections: [
    {
      id: "examples",
      title: { fr: "Des questions à essayer", en: "Questions to try" },
      lines: [
        { fr: "Qu'est-ce que je dois faire aujourd'hui ?", en: "What do I have to do today?" },
        { fr: "Quelles commandes sont en retard ?", en: "Which orders are late?" },
        { fr: "Où en est la commande C-2026-0012 ?", en: "Where is order C-2026-0012?" },
        { fr: "Combien de demandes avons-nous reçues ce mois-ci ?", en: "How many requests did we receive this month?" },
        { fr: "Quels devis envoyés ont dépassé leur date ?", en: "Which quotes we sent are past their date?" },
        { fr: "Que reste-t-il à payer sur les commandes de Mme Alaoui ?", en: "What is left to pay on Mrs Alaoui's orders?" },
        { fr: "Quelles livraisons sont prévues cette semaine ?", en: "Which deliveries are planned this week?" },
        { fr: "Quels matériaux sont sous leur minimum ?", en: "Which materials are below their minimum?" },
      ],
    },
    {
      id: "today",
      title: { fr: "Ce qu'il fait aujourd'hui", en: "What it does today" },
      lines: [
        { fr: "Il cherche, liste et compte : demandes, devis, commandes, clients, livraisons, rendez-vous, produits, stock, fournisseurs, factures, SAV et avis. Chacun ne voit que ce que son rôle permet.", en: "It searches, lists and counts: requests, quotes, orders, clients, deliveries, appointments, products, stock, suppliers, invoices, after-sales and reviews. Each person sees only what their role allows." },
        { fr: "Si vous lui demandez un changement, il explique ce qui changerait et indique la page où le faire. Il ne le fait pas à votre place.", en: "If you ask for a change, it explains what would change and names the page to do it on. It does not do it for you." },
        { fr: "Il ne sait pas encore lire les photos. Une photo ajoutée est seulement gardée avec la conversation.", en: "It cannot read photos yet. A photo you add is only kept with the conversation." },
        { fr: "Il peut se tromper. Ouvrez la fiche avant de décider, surtout pour un montant ou une date.", en: "It can be wrong. Open the record before you decide, above all for an amount or a date." },
      ],
    },
    {
      id: "tap",
      title: { fr: "Ce qui demande votre geste", en: "What needs your tap" },
      lines: [
        { fr: "Tous les changements. L'assistant ne fait que lire : un prix, un paiement, une facture ou un message à un client se fait sur sa page, avec vos boutons habituels.", en: "Every change. The assistant only reads: a price, a payment, an invoice or a message to a client is done on its own page, with your usual buttons." },
        { fr: "Pourquoi : un message envoyé ou un prix vu par un client ne se rattrape pas. C'est donc une personne qui décide.", en: "Why: a message that was sent, or a price a client has seen, cannot be taken back. So a person decides." },
      ],
    },
    {
      id: "undo",
      title: { fr: "Annuler", en: "Undo" },
      lines: [
        { fr: "L'assistant ne change rien : il n'y a rien à annuler après lui.", en: "The assistant changes nothing, so there is nothing of its own to undo." },
        { fr: "Pour vos propres changements, certaines pages montrent «Annuler» pendant quelques secondes, juste après.", en: "For your own changes, some pages show “Undo” for a few seconds, just after." },
        { fr: "Plus tard, le propriétaire et le gérant peuvent lui demander qui a changé une fiche et ce qu'elle disait avant, puis la corriger sur sa page.", en: "Later, the owner and the manager can ask it who changed a record and what it said before, then correct it on its page." },
      ],
    },
    {
      id: "cost",
      title: { fr: "Ce qu'il coûte", en: "What it costs" },
      lines: [
        { fr: "Chaque question est payante. Le propriétaire et le gérant voient la dépense dans «Réglages», «Assistant».", en: "Every question costs money. The owner and the manager see the spending in “Settings”, “Assistant”.", href: "/admin/settings/assistant" },
        { fr: "Le propriétaire y fixe une limite par personne et par jour, et une pour tout l'atelier. Une limite atteinte arrête l'assistant jusqu'au lendemain ; le reste de l'admin continue.", en: "There the owner sets a limit per person per day, and one for the whole workshop. When a limit is reached the assistant stops until the next day; the rest of the admin keeps working." },
        { fr: "Le budget du mois prévient le propriétaire à 80 %, mais n'arrête rien.", en: "The month's budget warns the owner at 80%, but stops nothing." },
        { fr: "Les raccourcis au-dessus de la question, comme «Commandes en retard», et «Voir la suite» ne coûtent rien.", en: "The shortcuts above the question, such as “Late orders”, and “Show more” cost nothing." },
      ],
    },
    {
      id: "data",
      title: { fr: "Ce qui part chez Anthropic", en: "What is sent to Anthropic" },
      lines: [
        { fr: "L'assistant utilise Claude, de la société américaine Anthropic. Elle garde ce qu'elle reçoit 30 jours.", en: "The assistant uses Claude, from the American company Anthropic. It keeps what it receives for 30 days." },
        { fr: "Elle reçoit votre question telle que vous l'écrivez, le reste de la conversation, votre nom, votre rôle, la page ouverte et les fiches lues pour répondre : noms des clients, villes, messages, montants.", en: "It receives your question as you wrote it, the rest of the conversation, your name, your role, the open page, and the records read to answer: clients' names, cities, messages, amounts." },
        { fr: "Le téléphone, l'e-mail et l'adresse d'une fiche ne sont pas envoyés. Mais ce que vous tapez part tel quel, et une adresse écrite par un client dans son message peut partir aussi.", en: "The phone number, e-mail and address on a record are not sent. But what you type goes as it is, and an address a client wrote in a message can go too." },
        { fr: "N'écrivez jamais un mot de passe, un code ou un numéro de carte dans une question.", en: "Never write a password, a code or a card number in a question." },
        { fr: "Vos conversations restent aussi dans l'admin. Vos collègues ne les voient pas.", en: "Your conversations also stay in the admin. Your colleagues do not see them." },
      ],
    },
    {
      id: "never",
      title: { fr: "Ce qu'il ne fait jamais", en: "What it never does" },
      lines: [
        { fr: "Supprimer une fiche.", en: "Delete a record." },
        { fr: "Toucher à l'équipe, aux rôles, aux mots de passe ou aux réglages de l'entreprise.", en: "Touch the team, the roles, the passwords or the company settings." },
        { fr: "Envoyer un message sans vous.", en: "Send a message without you." },
        { fr: "Fixer un prix lui-même : les prix viennent toujours du calcul de la boutique.", en: "Set a price itself: prices always come from the shop's own calculation." },
        { fr: "Montrer à quelqu'un ce que son rôle ne permet pas de voir.", en: "Show someone what their role does not let them see." },
      ],
    },
  ],
  pages: ["/admin/settings/assistant"],
  words: "assistant ia ai claude anthropic question demander ask chat confidentialité privacy données data 30 jours days annuler undo coût cost",
};

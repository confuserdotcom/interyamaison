import type { Cap } from "@/lib/admin/permissions/matrix";
import { ASSISTANT_GUIDE } from "./assistantGuide";

/**
 * The admin's help (CON-310): short articles in French and English, each a few numbered steps with
 * a link to the page where the step is done. One source for the help panel, Ctrl K and the
 * *Aide* pages.
 *
 * A button or page named in an article is written «as on screen» in French and “as on screen” in
 * English. help.test.ts checks each one still exists in the admin, so a renamed button fails the
 * tests instead of leaving the help wrong.
 */
type T = { fr: string; en: string };

export type Topic = "start" | "sales" | "workshop" | "money" | "after" | "catalogue" | "team";

export const TOPICS: { id: Topic; title: T; line: T }[] = [
  { id: "start", title: { fr: "Bien démarrer", en: "Getting started" }, line: { fr: "Se repérer et trouver vite.", en: "Find your way and find things fast." } },
  { id: "sales", title: { fr: "Demandes et devis", en: "Requests and quotes" }, line: { fr: "De la demande du client à la commande.", en: "From the client's request to the order." } },
  { id: "workshop", title: { fr: "L'atelier", en: "The workshop" }, line: { fr: "Fabriquer, livrer, suivre le stock.", en: "Make, deliver, keep track of stock." } },
  { id: "money", title: { fr: "Paiements et factures", en: "Payments and invoices" }, line: { fr: "Acompte, solde, factures, annulations.", en: "Deposit, balance, invoices, cancellations." } },
  { id: "after", title: { fr: "Après la vente", en: "After the sale" }, line: { fr: "SAV et avis des clients.", en: "After-sales and client reviews." } },
  { id: "catalogue", title: { fr: "La boutique", en: "The shop" }, line: { fr: "Produits, photos, prix et promotions.", en: "Products, photos, prices and promotions." } },
  { id: "team", title: { fr: "L'équipe et l'accès", en: "The team and access" }, line: { fr: "Inviter, rôles, mot de passe.", en: "Invite, roles, password." } },
];

/** one step; `href` adds an "Ouvrir" link to the page where it is done */
export type HelpStep = T & { href?: string };

/** a titled list under the steps, for what is not a step: what a tool can do, what it never does */
export type HelpSection = { id: string; title: T; lines: HelpStep[] };

export type HelpArticle = {
  /** its address: /admin/aide/<id>; never rename one, links point at it */
  id: string;
  topic: Topic;
  title: T;
  /** one sentence: what it is for */
  summary: T;
  steps: HelpStep[];
  sections?: HelpSection[];
  /** "Bon à savoir": what people get wrong, or what happens by itself */
  tips?: T[];
  /** the admin pages where it is offered first (a page and the records under it) */
  pages: string[];
  /** shown only to roles that may do it */
  cap?: Cap | Cap[];
  /** more words people may search with, both languages */
  words?: string;
};

export const ARTICLES: HelpArticle[] = [
  // ------------------------------------------------------------------ getting started
  {
    id: "se-reperer",
    topic: "start",
    title: { fr: "Se repérer dans l'admin", en: "Finding your way around the admin" },
    summary: { fr: "Où est quoi, et comment trouver n'importe quoi en deux secondes.", en: "What is where, and how to find anything in two seconds." },
    steps: [
      { fr: "« Aujourd'hui » montre le travail du jour : demandes sans réponse, commandes en retard ou promises cette semaine, livraisons prévues, factures à encaisser, matériaux qui manquent.", en: "“Today” shows the day's work: unanswered requests, orders late or promised this week, planned deliveries, invoices to collect, materials running low.", href: "/admin" },
      { fr: "Le menu de gauche suit le travail : «Boîte de réception», «Devis», «Commandes», puis l'atelier, les clients, le stock, la boutique et l'argent. Sur téléphone, les quatre pages les plus utilisées sont en bas, le reste dans «Plus».", en: "The menu on the left follows the work: “Inbox”, “Quotes”, “Orders”, then the workshop, clients, stock, shop and money. On a phone, the four pages used most are at the bottom, the rest under “More”." },
      { fr: "Pour trouver un client, une commande ou une page : Ctrl K (⌘ K sur Mac), ou la loupe. Tapez un nom, un téléphone ou un numéro comme C-2026-0012.", en: "To find a client, an order or a page: Ctrl K (⌘ K on a Mac), or the magnifier. Type a name, a phone number or a number such as C-2026-0012." },
      { fr: "La cloche ouvre les «Notifications» : chacun choisit les alertes qu'il reçoit sur son téléphone, avec «Activer sur cet appareil».", en: "The bell opens “Notifications”: each person picks the alerts they get on their phone, with “Turn on for this device”." },
      { fr: "Le point d'interrogation, en haut, ouvre cette aide. Elle reste ouverte à côté de la page pendant que vous suivez les étapes.", en: "The question mark at the top opens this help. It stays open beside the page while you follow the steps." },
    ],
    tips: [
      { fr: "Votre menu vous appartient : «Personnaliser le menu», dans le menu de votre compte, cache ou range les pages.", en: "Your menu is yours: “Customise the menu”, in your account menu, hides or reorders pages." },
      { fr: "La touche ? montre tous les raccourcis clavier.", en: "The ? key shows every keyboard shortcut." },
    ],
    pages: ["/admin"],
    words: "menu recherche search ctrl k raccourcis shortcuts navigation début start",
  },

  {
    id: "demo",
    topic: "start",
    title: { fr: "S'entraîner avec la démo", en: "Practise with the demo" },
    summary: { fr: "Une semaine de travail inventée pour essayer l'admin sans toucher aux vrais clients, qui s'efface toute seule.", en: "A made-up week of work to try the admin without touching real clients, which deletes itself." },
    steps: [
      { fr: "«Réglages», «Démo». Choisissez quand elle s'efface (ce soir, demain soir, dans 3 ou 7 jours), puis «Charger la démo».", en: "“Settings”, “Demo”. Choose when it deletes itself (tonight, tomorrow evening, in 3 or 7 days), then “Load the demo”.", href: "/admin/settings/demo" },
      { fr: "Neuf demandes, des devis, quatre commandes à différentes étapes, une livraison, une visite et du stock apparaissent partout. Répondez, faites un devis, cochez une étape, planifiez une livraison : comme pour de vrai.", en: "Nine requests, quotes, four orders at different steps, a delivery, a visit and stock appear everywhere. Reply, quote, tick a step, plan a delivery: as for real." },
      { fr: "Un bandeau sur chaque page rappelle que la démo est en cours, et quand elle s'efface.", en: "A banner on every page reminds everyone the demo is running, and when it deletes itself." },
      { fr: "À l'heure choisie, tout ce qu'elle a créé s'efface tout seul, photos comprises ; la numérotation reprend après le dernier document réel. Pour la terminer avant, «Terminer la démo maintenant».", en: "At the chosen time, everything it created deletes itself, photos included; numbering carries on after the last real document. To end it sooner, “End the demo now”." },
    ],
    tips: [
      { fr: "Une commande de démo ne se facture pas et n'a pas de lien de paiement par carte : un vrai numéro de facture ou de l'argent réel ne se perdent jamais dans un essai.", en: "A demo order gets no invoice and no card payment link: a real invoice number or real money is never lost in a trial." },
      { fr: "Les clients de démo ont des adresses e-mail qui ne peuvent pas recevoir de message, et les automatisations les ignorent.", en: "Demo clients have e-mail addresses that cannot receive anything, and the automations skip them." },
    ],
    pages: ["/admin/settings/demo"],
    cap: "practice.wipe",
    words: "demo démo démonstration essai practice entraînement test exemple sample former training",
  },

  // ------------------------------------------------------------------ sales
  {
    id: "demande-du-site",
    topic: "sales",
    title: { fr: "Une demande arrive du site : répondre et faire le devis", en: "A request comes from the website: reply and quote" },
    summary: { fr: "Du message du client à un devis envoyé, en quelques minutes.", en: "From the client's message to a quote sent, in a few minutes." },
    steps: [
      { fr: "Ouvrez la «Boîte de réception». Une demande sans réponse depuis plus de 24 h passe en rouge.", en: "Open the “Inbox”. A request unanswered for more than 24 h turns red.", href: "/admin/requests" },
      { fr: "Ouvrez la demande : la pièce voulue, ses mesures et les fichiers du client sont en haut.", en: "Open the request: the piece wanted, its sizes and the client's files are at the top." },
      { fr: "Répondez vite : «Proposer une réponse» (ou «Préparer une réponse») écrit un brouillon à relire, puis «Envoyer sur WhatsApp» ou «Envoyer l'e-mail». Un appel se note avec «Noter l'appel».", en: "Reply quickly: “Suggest a reply” (or “Prepare a reply”) writes a draft to read over, then “Send on WhatsApp” or “Send the e-mail”. A call is logged with “Log the call”." },
      { fr: "«Faire un devis» : le devis part de ce que le client a dessiné ou de vos mesures. Il ne reste qu'à mettre les prix, avec «Ajouter une ligne» pour la pose ou la livraison.", en: "“Make a quote”: the quote starts from what the client drew or from your measurements. You only add the prices, with “Add a line” for fitting or delivery." },
      { fr: "Le devis s'enregistre tout seul («Brouillon enregistré»). Envoyez-le avec «Envoyer sur WhatsApp» ou «Envoyer par e-mail» : le client reçoit son lien et le PDF.", en: "The quote saves by itself (“Draft saved”). Send it with “Send on WhatsApp” or “Send by e-mail”: the client gets their link and the PDF." },
    ],
    tips: [
      { fr: "Pour un miroir sur mesure, prenez rendez-vous pour les mesures avant le devis : «Ajouter un rendez-vous» dans l'«Agenda».", en: "For a made-to-measure mirror, book a visit to measure before the quote: “Add an appointment” in the “Calendar”." },
    ],
    pages: ["/admin/requests", "/admin/demandes"],
    cap: "sales.read",
    words: "demande request inbox boîte répondre reply devis quote whatsapp e-mail brouillon draft",
  },
  {
    id: "devis-accepte",
    topic: "sales",
    title: { fr: "Le client accepte le devis : la commande", en: "The client accepts the quote: the order" },
    summary: { fr: "Ce qui se passe quand le client dit oui, sur son lien ou de vive voix.", en: "What happens when the client says yes, on their link or in person." },
    steps: [
      { fr: "Le client lit le devis sur son «Lien de suivi du client» et l'accepte d'un bouton. La commande se crée toute seule, numérotée C-2026-….", en: "The client reads the quote on their “Client's tracking link” and accepts it with one button. The order is created by itself, numbered C-2026-…." },
      { fr: "S'il vous dit oui par téléphone ou à l'atelier : ouvrez le devis, «Le client accepte», vérifiez le prix, puis «Créer la commande».", en: "If they say yes on the phone or at the workshop: open the quote, “The client accepts”, check the price, then “Create the order”.", href: "/admin/quotes" },
      { fr: "Les matériaux de la pièce (verre, cadre, LED…) sont réservés pour cette commande. Ils apparaissent sur la commande et dans le stock comme réservés.", en: "The piece's materials (glass, frame, LED…) are reserved for this order. They show on the order and in stock as reserved." },
      { fr: "Il veut changer quelque chose ? «Faire une nouvelle version» : l'ancienne reste visible, et vous voyez laquelle a été acceptée.", en: "They want a change? “Make a new version”: the old one stays visible, and you see which one was accepted." },
      { fr: "Il refuse ? «Classer refusé», avec la raison : elle sert à comprendre ce qui se vend moins.", en: "They decline? “Mark declined”, with the reason: it helps to see what sells less." },
    ],
    tips: [
      { fr: "Une fois la commande créée, seul le gérant peut changer son prix.", en: "Once the order exists, only the manager can change its price." },
    ],
    pages: ["/admin/quotes"],
    cap: "sales.read",
    words: "accepter accept commande order version refus declined lien link",
  },
  {
    id: "client-au-telephone",
    topic: "sales",
    title: { fr: "Un client appelle ou passe à l'atelier", en: "A client calls or comes to the workshop" },
    summary: { fr: "Ce qu'on peut faire aujourd'hui pour un client qui n'est pas passé par le site.", en: "What can be done today for a client who did not come through the website." },
    steps: [
      { fr: "Dans la «Boîte de réception», «Nouvelle demande».", en: "In the “Inbox”, “New request”.", href: "/admin/requests/nouvelle" },
      { fr: "Choisissez comment il a demandé (téléphone, showroom, WhatsApp, autre), puis son nom et son téléphone. L'e-mail et la ville sont facultatifs.", en: "Pick how they asked (phone, showroom, WhatsApp, other), then their name and phone. The e-mail and city are optional." },
      { fr: "Écrivez ce qu'il veut avec ses mots, et les dimensions si vous les avez. «Enregistrer la demande».", en: "Write what they want in their words, and the sizes if you have them. “Save the request”." },
      { fr: "La demande s'ouvre comme celles du site : répondez, «Prendre rendez-vous» ou «Faire un devis».", en: "The request opens like the website's: reply, “Book an appointment” or “Make a quote”." },
    ],
    tips: [
      { fr: "Un client déjà connu est retrouvé par son numéro : sa fiche garde son nom et son historique, la demande s'y ajoute.", en: "A client we already know is found by their number: their card keeps its name and history, and the request is added to it." },
    ],
    pages: ["/admin/clients", "/admin/requests"],
    cap: "sales.read",
    words: "téléphone phone appel call showroom passage walk-in nouveau client new client whatsapp",
  },

  {
    id: "rendez-vous",
    topic: "sales",
    title: { fr: "Prendre rendez-vous chez le client ou au showroom", en: "Book a visit at the client's or the showroom" },
    summary: { fr: "Prendre les mesures avant le devis, ou recevoir un client au showroom.", en: "Measure before the quote, or welcome a client at the showroom." },
    steps: [
      { fr: "Dans l'«Agenda», «Ajouter un rendez-vous». Cherchez le client par son nom ou son téléphone.", en: "In the “Calendar”, “Add an appointment”. Find the client by name or phone.", href: "/admin/calendar" },
      { fr: "Pour une demande, choisissez une prise de mesures chez le client ou une visite au showroom ; sans demande, une visite au showroom. Puis le jour et l'heure.", en: "For a request, choose a measuring visit at the client's or a showroom visit; with no request, a showroom visit. Then the day and time." },
      { fr: "«Confirmer sur WhatsApp» envoie le rendez-vous au client.", en: "“Confirm on WhatsApp” sends the appointment to the client." },
      { fr: "Après la visite, «Compléter les mesures», puis «Faire un devis» depuis la demande : le devis part de ces mesures.", en: "After the visit, “Complete the measurements”, then “Make a quote” from the request: the quote starts from those measurements." },
    ],
    tips: [
      { fr: "Le client n'est pas venu ? «Client absent» le note, sans effacer le rendez-vous.", en: "The client did not come? “Client not there” records it, without deleting the appointment." },
    ],
    pages: ["/admin/calendar"],
    cap: "sales.read",
    words: "rendez-vous appointment visite visit mesures measure showroom agenda calendar",
  },

  // ------------------------------------------------------------------ workshop
  {
    id: "fabriquer",
    topic: "workshop",
    title: { fr: "Lancer et suivre la fabrication", en: "Start and follow the making" },
    summary: { fr: "Une commande passe par l'atelier, étape par étape, et le client le voit.", en: "An order goes through the workshop, step by step, and the client sees it." },
    steps: [
      { fr: "Sur la commande, «Lancer la fabrication».", en: "On the order, “Start making”.", href: "/admin/orders" },
      { fr: "Chaque miroir a ses «Étapes» : découpe, cadre, verre, LED, anti-buée, contrôle, emballage. Cochez-les au fur et à mesure ; le client voit l'avancement sur son lien.", en: "Each mirror has its “Steps”: cutting, frame, glass, LED, anti-fog, check, packing. Tick them as you go; the client sees the progress on their link." },
      { fr: "Cocher la découpe compte les matériaux réservés comme utilisés : le stock se met à jour tout seul.", en: "Ticking the cutting counts the reserved materials as used: the stock updates by itself." },
      { fr: "Tout est fait : «Marquer prête». La commande passe dans les livraisons à prévoir.", en: "All done: “Mark ready”. The order moves to the deliveries to plan." },
      { fr: "La page «Production» montre tout l'atelier, rangé par étape, avec ce qui est en retard.", en: "The “Production” page shows the whole workshop, by step, with what is late.", href: "/admin/production" },
    ],
    pages: ["/admin/production", "/admin/orders"],
    cap: "production.work",
    words: "fabrication production atelier workshop étapes steps découpe cutting prête ready",
  },
  {
    id: "livrer",
    topic: "workshop",
    title: { fr: "Livrer une pièce", en: "Deliver a piece" },
    summary: { fr: "Prévoir le trajet, prévenir le client, noter la livraison.", en: "Plan the trip, tell the client, record the delivery." },
    steps: [
      { fr: "Sur une commande prête, «Planifier la livraison» : le jour, l'adresse, la camionnette ou un coursier, et la pose si elle est prévue. Depuis la liste des «Livraisons», «Prévoir» fait de même.", en: "On a ready order, “Plan the delivery”: the day, the address, the van or a courier, and fitting if planned. From the “Deliveries” list, “Plan” does the same.", href: "/admin/deliveries" },
      { fr: "Imprimez le «Bon de livraison» et collez-le sur le colis : client, adresse, contenu, montant à encaisser.", en: "Print the “Delivery note” and tape it to the parcel: client, address, contents, amount to collect." },
      { fr: "Au départ, «En route» : le client est prévenu.", en: "When leaving, “On the way”: the client is told." },
      { fr: "À l'arrivée, notez la livraison, avec la signature du client sur le téléphone si possible («Livrée, avec la signature»). La photo prise sur place rejoint celles de la commande.", en: "On arrival, record the delivery, with the client's signature on the phone if possible (“Delivered, with signature”). The photo taken there joins the order's photos." },
    ],
    tips: [
      { fr: "Une grande commande peut partir en plusieurs fois : décochez un miroir pour le livrer plus tard.", en: "A big order can leave in several trips: untick a mirror to deliver it later." },
      { fr: "Un coursier qui encaisse garde l'argent « chez le coursier » jusqu'à «Le coursier a payé».", en: "A courier who collects keeps the money “with the courier” until “The courier has paid”." },
    ],
    pages: ["/admin/deliveries", "/admin/orders"],
    cap: "deliveries.read",
    words: "livraison delivery coursier courier camionnette van signature bon de livraison pose fitting",
  },
  {
    id: "stock",
    topic: "workshop",
    title: { fr: "Suivre le stock et commander", en: "Keep track of stock and order more" },
    summary: { fr: "Le stock suit les commandes tout seul ; vous recevez, comptez et commandez.", en: "Stock follows the orders by itself; you receive, count and reorder." },
    steps: [
      { fr: "Une commande réserve ses matériaux, la découpe les utilise, une annulation les rend. La page «Matériaux» montre le libre et le «Réservé par des commandes».", en: "An order reserves its materials, cutting uses them, a cancellation gives them back. The “Materials” page shows what is free and what is “Reserved by orders”.", href: "/admin/stock" },
      { fr: "Un matériau «Sous le minimum» est signalé sur « Aujourd'hui ». Préparez un «Nouveau bon» chez son fournisseur.", en: "A material “Below the minimum” is flagged on “Today”. Prepare a “New purchase order” with its supplier.", href: "/admin/stock/commandes" },
      { fr: "Quand la marchandise arrive, «Recevoir» : le stock monte d'autant. Ce qui manque reste attendu.", en: "When the goods arrive, “Receive”: stock goes up by that much. What is missing stays expected." },
      { fr: "Une fois par mois, «Compter» ce qu'il y a vraiment sur les étagères, puis «Enregistrer l'inventaire».", en: "Once a month, “Count” what is really on the shelves, then “Save the count”." },
    ],
    tips: [
      { fr: "L'équipe de l'atelier reçoit et compte sans voir les prix d'achat.", en: "Workshop staff receive and count without seeing purchase prices." },
    ],
    pages: ["/admin/stock"],
    cap: "stock.read",
    words: "stock matériaux materials inventaire count minimum fournisseur supplier bon de commande purchase order réception receive",
  },

  // ------------------------------------------------------------------ money
  {
    id: "encaisser",
    topic: "money",
    title: { fr: "Encaisser l'acompte et le solde", en: "Take the deposit and the balance" },
    summary: { fr: "Noter chaque paiement, pour savoir à tout moment ce qui reste dû.", en: "Record each payment, to know at any time what is still owed." },
    steps: [
      { fr: "Sur la commande, «Encaisser l'acompte» puis, à la fin, «Encaisser le solde». Dites comment (espèces, chèque, virement…) et la date.", en: "On the order, “Take the deposit” then, at the end, “Take the balance”. Say how (cash, cheque, transfer…) and the date.", href: "/admin/orders" },
      { fr: "Un autre montant ? «Noter un paiement». L'admin refuse un montant plus grand que ce qui reste.", en: "Another amount? “Save a payment”. The admin refuses an amount larger than what is left." },
      { fr: "Pour qu'il paie à distance : «Rappeler l'acompte sur WhatsApp», ou un «Lien de paiement par carte» une fois le paiement par carte branché.", en: "For them to pay from afar: “Remind about the deposit on WhatsApp”, or a “Card payment link” once card payment is connected." },
      { fr: "Un paiement noté par erreur se barre (avec la raison) : il reste dans l'historique.", en: "A payment recorded by mistake is struck out (with the reason): it stays in the history." },
    ],
    pages: ["/admin/orders"],
    cap: "payments.write",
    words: "paiement payment acompte deposit solde balance encaisser cash virement transfer chèque cheque carte card",
  },
  {
    id: "facturer",
    topic: "money",
    title: { fr: "Faire une facture", en: "Make an invoice" },
    summary: { fr: "Une facture depuis la commande, et un avoir si elle est fausse.", en: "An invoice from the order, and a credit note if it is wrong." },
    steps: [
      { fr: "La première fois, le gérant remplit les mentions légales (ICE, IF, RC, patente) dans «Réglages», «Facturation».", en: "The first time, the manager fills in the legal details (ICE, IF, RC, patente) in “Settings”, “Billing”.", href: "/admin/settings/billing" },
      { fr: "Sur la commande, «Faire une facture». Ajoutez l'ICE du client si c'est une entreprise.", en: "On the order, “Make an invoice”. Add the client's ICE if it is a company.", href: "/admin/orders" },
      { fr: "Envoyez-la «Envoyer par e-mail», ou téléchargez le PDF.", en: "Send it with “Send by e-mail”, or download the PDF." },
      { fr: "Une erreur ? Une facture ne se modifie pas : «Annuler par un avoir», puis refaites-la.", en: "A mistake? An invoice is never edited: “Cancel with a credit note”, then make it again." },
      { fr: "Toutes les factures du mois, et ce que chacune doit encore, sont dans «Factures».", en: "All the month's invoices, and what each one still owes, are in “Invoices”.", href: "/admin/invoices" },
    ],
    pages: ["/admin/invoices", "/admin/orders"],
    cap: "invoices.write",
    words: "facture invoice avoir credit note ice tva pdf comptable accountant",
  },
  {
    id: "annuler-commande",
    topic: "money",
    title: { fr: "Annuler une commande", en: "Cancel an order" },
    summary: { fr: "Ce que deviennent le stock réservé et l'argent déjà payé.", en: "What happens to the reserved stock and the money already paid." },
    steps: [
      { fr: "Sur la commande, «Annuler la commande», avec la raison.", en: "On the order, “Cancel the order”, with the reason.", href: "/admin/orders" },
      { fr: "Si le client a déjà payé, dites ce que devient cet argent : «Gardé par l'atelier», «Remboursé» ou «Avoir pour une prochaine commande».", en: "If the client has already paid, say what happens to that money: “Kept by the workshop”, “Refunded” or “Credit note for a next order”." },
      { fr: "Pour un remboursement, notez-le ensuite comme un paiement, en choisissant « Remboursement ».", en: "For a refund, then record it as a payment, choosing “Refund”." },
      { fr: "Les matériaux encore réservés reviennent en stock tout seuls.", en: "Materials still reserved go back to stock by themselves." },
    ],
    tips: [
      { fr: "Une commande déjà facturée s'annule aussi avec un avoir sur sa facture.", en: "An order already invoiced is also cancelled with a credit note on its invoice." },
    ],
    pages: ["/admin/orders"],
    cap: "sales.write",
    words: "annuler cancel remboursement refund avoir credit acompte deposit",
  },

  // ------------------------------------------------------------------ after the sale
  {
    id: "sav",
    topic: "after",
    title: { fr: "Un client signale un problème (SAV)", en: "A client reports a problem (after-sales)" },
    summary: { fr: "Une rayure, une LED qui ne s'allume plus : un dossier, suivi jusqu'à la solution.", en: "A scratch, an LED that no longer lights: a case, followed until it is fixed." },
    steps: [
      { fr: "Ouvrez la commande livrée, puis «Ouvrir un dossier SAV». Un dossier ne s'ouvre qu'après la livraison.", en: "Open the delivered order, then “Open an after-sales case”. A case only opens after delivery.", href: "/admin/orders" },
      { fr: "Décrivez le problème et ajoutez les photos du client. Elles restent privées. La «Garantie» dit tout de suite si la pièce est encore couverte.", en: "Describe the problem and add the client's photos. They stay private. The “Warranty” says at once whether the piece is still covered." },
      { fr: "Suivez le dossier depuis la page «SAV». Quand c'est fait, écrivez ce qui a été fait, puis marquez-le réglé.", en: "Follow the case from the “After-sales” page. When it is done, write what was done, then mark it settled.", href: "/admin/sav" },
    ],
    pages: ["/admin/sav"],
    cap: "sales.read",
    words: "sav after-sales problème problem garantie warranty réparation repair rayure scratch led",
  },
  {
    id: "avis",
    topic: "after",
    title: { fr: "Les avis des clients", en: "Client reviews" },
    summary: { fr: "Demander un avis après la livraison, le lire et y répondre.", en: "Ask for a review after delivery, read it and reply." },
    steps: [
      { fr: "Une fois la commande livrée, «Demander un avis» : le client l'écrit sur sa page de suivi.", en: "Once the order is delivered, “Ask for a review”: the client writes it on their tracking page.", href: "/admin/orders" },
      { fr: "Les avis arrivent dans «Avis des clients». Répondez, puis «Enregistrer la réponse» : le client la voit sur sa page.", en: "Reviews arrive in “Client reviews”. Reply, then “Save the reply”: the client sees it on their page.", href: "/admin/reviews" },
      { fr: "Un avis qui n'a pas sa place se masque («Masquer»). Seuls les avis dont le client est d'accord vont sur le site.", en: "A review that does not belong is hidden (“Hide”). Only reviews the client agreed to go on the website." },
    ],
    pages: ["/admin/reviews"],
    cap: "sales.read",
    words: "avis review étoiles stars répondre reply témoignage",
  },

  // ------------------------------------------------------------------ the shop
  {
    id: "nouveau-produit",
    topic: "catalogue",
    title: { fr: "Ajouter un produit à la boutique", en: "Add a product to the shop" },
    summary: { fr: "Une nouvelle pièce, de ses tailles à ses photos.", en: "A new piece, from its sizes to its photos." },
    steps: [
      { fr: "«Produits», puis «Nouveau produit». Donnez un nom, une famille, une description en français et en anglais.", en: "“Products”, then “New product”. Give a name, a family, a description in French and English.", href: "/admin/produits" },
      { fr: "Les tailles et leurs prix : tapez 60x90, la taille s'écrit toute seule. «Ajouter une taille» pour la suivante.", en: "Sizes and their prices: type 60x90 and the size writes itself. “Add a size” for the next one." },
      { fr: "Les finitions et les options, avec leur supplément. Si deux choix ne vont pas ensemble, «Ajouter une règle».", en: "Finishes and options, with their supplement. If two choices do not go together, “Add a rule”." },
      { fr: "«Ajouter des photos». Sur chaque photo, «Elle montre» dit quel choix on y voit.", en: "“Add photos”. On each photo, “It shows” says which choice is in it." },
      { fr: "Cochez «En ligne» et enregistrez. Il faut au moins une photo pour enregistrer un produit.", en: "Tick “Live” and save. A product needs at least one photo before it can be saved." },
    ],
    tips: [
      { fr: "« Une photo pour chaque aspect », sous les photos, dit quels aspects n'ont pas encore leur photo. «Exporter la liste» la donne pour la séance photo.", en: "“A photo for every look”, under the photos, says which looks have no photo yet. “Export the list” gives it for the photo shoot." },
    ],
    pages: ["/admin/produits"],
    cap: "catalogue.write",
    words: "produit product catalogue boutique shop taille size finition finish option règle rule photo",
  },
  {
    id: "changer-un-prix",
    topic: "catalogue",
    title: { fr: "Changer un prix", en: "Change a price" },
    summary: { fr: "Un prix ne change jamais sans que vous l'ayez vu avant et après.", en: "A price never changes without you seeing it before and after." },
    steps: [
      { fr: "Ouvrez le produit dans «Produits» et changez le prix de la taille ou le supplément.", en: "Open the product in “Products” and change the size's price or the supplement.", href: "/admin/produits" },
      { fr: "En enregistrant, l'admin montre chaque prix avant et après. Rien ne change tant que vous n'avez pas appuyé sur «Enregistrer ces prix».", en: "When you save, the admin shows each price before and after. Nothing changes until you press “Save these prices”." },
      { fr: "Les tarifs du sur-mesure (verre au m², cadre au mètre, LED…) sont dans «Tarifs», avec des exemples et un historique pour revenir en arrière.", en: "Made-to-measure rates (glass per m², frame per metre, LED…) are in “Prices”, with examples and a history to go back.", href: "/admin/boutique/prix" },
    ],
    tips: [
      { fr: "Le panier, la commande et la facture utilisent tous le même calcul : un prix changé l'est partout à la fois.", en: "The cart, the order and the invoice all use the same calculation: a changed price changes everywhere at once." },
    ],
    pages: ["/admin/produits", "/admin/boutique/prix"],
    cap: "catalogue.write",
    words: "prix price tarif rate augmenter raise supplément",
  },
  {
    id: "promotion",
    topic: "catalogue",
    title: { fr: "Lancer une promotion", en: "Run a promotion" },
    summary: { fr: "Une remise pour une période, sur tout ou sur des produits choisis.", en: "A discount for a period, on everything or on chosen products." },
    steps: [
      { fr: "«Promos», puis «Nouvelle promotion». Donnez le nom que les clients verront, par exemple « Soldes d'hiver ».", en: "“Promotions”, then “New promotion”. Give the name clients will see, for example “Winter sale”.", href: "/admin/boutique/promotions" },
      { fr: "Choisissez la remise (en % ou en DH par pièce), sur quoi elle porte, et ses dates. L'aperçu montre le prix de chaque pièce avant et après.", en: "Choose the discount (in % or in DH per piece), what it covers, and its dates. The preview shows each piece's price before and after." },
      { fr: "Elle s'affiche sur le site dès sa date de début, et s'arrête seule à la fin. «Arrêter» la coupe plus tôt.", en: "It shows on the website from its start date, and stops by itself at the end. “Stop” ends it sooner." },
    ],
    tips: [
      { fr: "Avec un code, seuls les clients qui le tapent ont la remise.", en: "With a code, only clients who type it get the discount." },
    ],
    pages: ["/admin/boutique/promotions"],
    cap: "catalogue.write",
    words: "promotion promo soldes sale remise discount code réduction",
  },
  {
    id: "retirer-un-produit",
    topic: "catalogue",
    title: { fr: "Retirer un produit sans le supprimer", en: "Take a product off sale without deleting it" },
    summary: { fr: "Le cacher du site, et le remettre plus tard tel quel.", en: "Hide it from the website, and bring it back later as it was." },
    steps: [
      { fr: "Ouvrez le produit dans «Produits» et décochez «En ligne», puis enregistrez. Il est «Masqué» : le site ne le montre plus.", en: "Open the product in “Products”, untick “Live”, then save. It is “Hidden”: the website no longer shows it.", href: "/admin/produits" },
      { fr: "Les commandes passées gardent ce produit tel qu'il était. Recochez «En ligne» pour le remettre.", en: "Past orders keep the product as it was. Tick “Live” again to bring it back." },
    ],
    pages: ["/admin/produits"],
    cap: "catalogue.write",
    words: "masquer hide retirer remove rupture out of stock hors ligne offline",
  },

  // ------------------------------------------------------------------ team
  {
    id: "inviter",
    topic: "team",
    title: { fr: "Inviter quelqu'un dans l'équipe", en: "Invite someone to the team" },
    summary: { fr: "Un accès pour chaque personne, avec le rôle qui lui va.", en: "Access for each person, with the role that suits them." },
    steps: [
      { fr: "«Réglages», «Équipe», puis «Inviter quelqu'un» : son nom, son e-mail et son rôle.", en: "“Settings”, “Team”, then “Invite someone”: their name, e-mail and role.", href: "/admin/settings/users" },
      { fr: "«Créer l'invitation» donne un lien, valable 24 heures et une seule fois. Envoyez-le par WhatsApp : la personne choisit son mot de passe en l'ouvrant.", en: "“Create the invitation” gives a link, valid for 24 hours and once only. Send it on WhatsApp: the person picks their password when they open it." },
      { fr: "Les rôles : Propriétaire et Gérant voient tout, prix d'achat et marges compris ; Atelier travaille les demandes, commandes et livraisons sans voir les coûts ; Artisan, la fabrication et le stock ; Comptable, l'argent et les factures.", en: "The roles: Owner and Manager see everything, purchase prices and margins included; Workshop works requests, orders and deliveries without seeing costs; Artisan, making and stock; Accountant, money and invoices." },
      { fr: "Quelqu'un part ? «Couper l'accès» : il est déconnecté tout de suite. Son travail reste à son nom.", en: "Someone leaves? “Cut access”: they are signed out at once. Their work stays under their name." },
    ],
    tips: [
      { fr: "Lien perdu, ou passé les 24 heures : refaites l'invitation avec le même e-mail, un nouveau lien remplace l'ancien.", en: "Link lost, or past the 24 hours: invite them again with the same e-mail, a new link replaces the old one." },
    ],
    pages: ["/admin/settings/users"],
    cap: "users.manage",
    words: "équipe team inviter invite rôle role accès access employé staff",
  },
  {
    id: "film-accueil",
    topic: "catalogue",
    title: { fr: "Changer le film de la page d'accueil", en: "Change the home page's film" },
    summary: { fr: "Choisir le film qui passe en haut du site.", en: "Choose the film that plays at the top of the site." },
    steps: [
      { fr: "«Réglages», «Page d'accueil». Chaque film se regarde avant de choisir.", en: "“Settings”, “Home page”. Watch each film before choosing.", href: "/admin/settings/home" },
      { fr: "Cochez le film voulu, puis «Mettre ce film sur le site». Les visiteurs suivants le voient tout de suite.", en: "Tick the film you want, then “Put this film on the site”. The next visitors see it right away." },
    ],
    tips: [
      { fr: "Un nouveau film se prépare d'abord : poids léger, première image, et textes lisibles par-dessus. Il apparaît ensuite dans cette liste.", en: "A new film is prepared first: light file, first picture, and words readable over it. It then appears in this list." },
    ],
    pages: ["/admin/settings/home"],
    cap: "company.manage",
    words: "vidéo video film hero accueil home page site changer change",
    },
    {
    id: "historique",
    topic: "team",
    title: { fr: "Voir qui a changé quoi", en: "See who changed what" },
    summary: { fr: "Chaque ajout, modification et suppression, avec la personne et l'heure.", en: "Every addition, change and deletion, with the person and the time." },
    steps: [
      { fr: "«Réglages», «Historique» : le plus récent est en haut. Touchez un numéro ou un nom pour ouvrir la fiche.", en: "“Settings”, “History”: the newest is at the top. Tap a number or a name to open the record.", href: "/admin/settings/history" },
      { fr: "Un changement fait par l'assistant porte «via l'assistant», à côté du nom de la personne qui le lui a demandé. «Assistant» ne montre que ceux-là.", en: "A change the assistant made says “via the assistant”, next to the name of the person who asked for it. “Assistant” shows only those." },
    ],
    pages: ["/admin/settings/history"],
    cap: "automations",
    words: "historique history journal qui who changement change modifié supprimé deleted assistant trace",
  },
  {
    id: "cout-assistant",
    topic: "team",
    title: { fr: "Suivre ce que coûte l'assistant", en: "Follow what the assistant costs" },
    summary: { fr: "La dépense du jour et du mois, et les limites à ne pas dépasser.", en: "The day's and the month's spending, and the limits not to pass." },
    steps: [
      { fr: "«Réglages», «Assistant» : la dépense du jour et du mois en dirhams et en dollars, puis jour par jour et par personne.", en: "“Settings”, “Assistant”: the day's and the month's spending in dirhams and dollars, then day by day and per person.", href: "/admin/settings/assistant" },
      { fr: "Dans «Limites», le propriétaire fixe ce que chacun et tout l'atelier peuvent dépenser par jour, puis «Enregistrer».", en: "In “Limits”, the owner sets what each person and the whole workshop may spend per day, then “Save”." },
    ],
    tips: [
      { fr: "Une limite atteinte arrête l'assistant jusqu'au lendemain. Tout le reste de l'admin continue.", en: "A limit that is reached stops the assistant until the next day. The rest of the admin keeps working." },
      { fr: "Le propriétaire est prévenu sur son téléphone à 80 % du budget du mois, s'il a activé les notifications.", en: "The owner is told on their phone at 80% of the month's budget, if they turned notifications on." },
    ],
    pages: ["/admin/settings/assistant"],
    cap: "automations",
    words: "assistant coût cost dépense spending budget limite limit plafond cap dollar ia ai",
  },
  ASSISTANT_GUIDE,
  {
    id: "mot-de-passe",
    topic: "team",
    title: { fr: "Mot de passe oublié, téléphone perdu", en: "Forgot the password, lost the phone" },
    summary: { fr: "Retrouver l'accès à l'admin.", en: "Get back into the admin." },
    steps: [
      { fr: "Mot de passe oublié : sur la page de connexion, «Mot de passe oublié». Vous recevez un lien par e-mail pour en choisir un nouveau.", en: "Forgot the password: on the sign-in page, “Forgot password”. You get a link by e-mail to choose a new one." },
      { fr: "Le propriétaire, le gérant et le comptable entrent aussi un «Code de sécurité» à 6 chiffres, affiché par une application comme Google Authenticator sur leur téléphone.", en: "The owner, the manager and the accountant also enter a 6-digit “Security code”, shown by an app such as Google Authenticator on their phone." },
      { fr: "Téléphone perdu ou changé : le propriétaire ouvre «Réglages», «Équipe», puis «Réinitialiser le code» à côté de la personne. À sa prochaine connexion, avec son mot de passe, elle crée un nouveau code sur son téléphone.", en: "Phone lost or changed: the owner opens “Settings”, “Team”, then “Reset the code” next to the person. At their next sign-in, with their password, they set up a new code on their phone.", href: "/admin/settings/users" },
    ],
    tips: [
      { fr: "Personne ne réinitialise son propre code : pour le propriétaire, c'est un autre propriétaire qui le fait. Gardez donc deux propriétaires si vous le pouvez.", en: "Nobody resets their own code: for the owner, another owner does it. So keep two owners if you can." },
      { fr: "Téléphone volé : réinitialisez le code et coupez aussi l'accès de la personne, le temps qu'elle change son mot de passe.", en: "Phone stolen: reset the code and also cut the person's access while they change their password." },
    ],
    pages: ["/admin/settings/users"],
    words: "mot de passe password oublié forgot code 2fa authenticator téléphone phone perdu lost connexion sign in login",
  },
];

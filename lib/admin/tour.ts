import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

/**
 * The guided tour and the first-visit tips (CON-310, step 3). Pure data and choices; the frame
 * draws them. Words that name something on screen are written «as on screen» and “as on screen”,
 * and lib/admin/help/help.test.ts checks they still exist, as for the help articles.
 */
type T = { fr: string; en: string };

/**
 * One stop of the tour. `nav` is the place it points at (a key of lib/admin/nav.ts), found in the
 * sidebar, or in its folded `group`, or in the phone's bottom bar; `at` is any other element. With
 * neither, or when none shows on this screen, the card stands in the middle of the screen.
 */
export type TourStep = { id: string; title: T; body: T; nav?: string; href?: string; group?: string; at?: string; cap?: Cap };

/** the day's flow, from the request to the delivery, about a minute long */
export const DAY_TOUR: TourStep[] = [
  {
    id: "bienvenue",
    title: { fr: "Bienvenue dans l'admin", en: "Welcome to the admin" },
    body: { fr: "Une minute pour voir le chemin d'une commande, de la demande à la livraison. Échap ferme la visite à tout moment.", en: "One minute to see an order's path, from the request to the delivery. Escape closes the tour at any time." },
  },
  {
    id: "aujourdhui", nav: "today", href: "/admin",
    title: { fr: "Aujourd'hui", en: "Today" },
    body: { fr: "Ce qui vous attend : les demandes sans réponse, les rappels, les rendez-vous et les livraisons du jour. Le plus en retard d'abord.", en: "What is waiting for you: unanswered requests, call-backs, the day's visits and deliveries. The most overdue first." },
  },
  {
    id: "boite", nav: "inbox", href: "/admin/requests", cap: "sales.read",
    title: { fr: "La boîte de réception", en: "The inbox" },
    body: { fr: "Chaque demande du site, et de WhatsApp quand il est branché, arrive ici. Une réponse le jour même fait souvent la vente.", en: "Every request from the website, and from WhatsApp once connected, lands here. A reply the same day often makes the sale." },
  },
  {
    id: "devis", nav: "quotes", href: "/admin/quotes", cap: "sales.read",
    title: { fr: "Les devis", en: "Quotes" },
    body: { fr: "Un devis part de la demande, s'enregistre tout seul et s'envoie par WhatsApp ou e-mail. Le client l'accepte sur son lien.", en: "A quote starts from the request, saves by itself and goes out on WhatsApp or by e-mail. The client accepts it on their link." },
  },
  {
    id: "commandes", nav: "orders", href: "/admin/orders", cap: "sales.read",
    title: { fr: "Les commandes", en: "Orders" },
    body: { fr: "Un devis accepté devient une commande. Depuis sa page : les paiements, la fabrication, la livraison et la facture.", en: "An accepted quote becomes an order. From its page: payments, making, delivery and the invoice." },
  },
  {
    id: "atelier", nav: "production", href: "/admin/production", group: "atelier", cap: "production.work",
    title: { fr: "L'atelier", en: "The workshop" },
    body: { fr: "La fabrication étape par étape, les livraisons et l'agenda. Le client suit l'avancement sur son lien.", en: "Making step by step, deliveries and the calendar. The client follows the progress on their link." },
  },
  {
    id: "aide", at: "[data-help-button]",
    title: { fr: "Une question ?", en: "A question?" },
    body: { fr: "Le point d'interrogation ouvre l'aide à côté de la page, avec des fiches pas à pas. Ctrl K cherche tout : clients, commandes, pages et aide.", en: "The question mark opens the help beside the page, with step-by-step articles. Ctrl K searches everything: clients, orders, pages and help." },
  },
];

/** the tour for this role: only the places it may open */
export const tourFor = (role: Role): TourStep[] => DAY_TOUR.filter((s) => !s.cap || can(role, s.cap));

/**
 * One tip, shown once, the first time a person opens a list page: a power move the page does not
 * say by itself. `desk`: about the keyboard, so not on a phone.
 */
export type Hint = { id: string; page: string; text: T; help?: string; cap?: Cap; desk?: true };

export const HINTS: Hint[] = [
  {
    id: "boite", page: "/admin/requests", cap: "sales.read", desk: true, help: "se-reperer",
    text: { fr: "Astuce : la touche / cherche dans la liste, puis j et k passent d'une ligne à l'autre.", en: "Tip: the / key searches the list, then j and k move from one row to the next." },
  },
  {
    id: "devis", page: "/admin/quotes", cap: "sales.read", help: "demande-du-site",
    text: { fr: "Astuce : un devis s'enregistre tout seul pendant que vous l'écrivez («Brouillon enregistré»). Rien à chercher pour le garder.", en: "Tip: a quote saves by itself while you write it (“Draft saved”). Nothing to press to keep it." },
  },
  {
    id: "commandes", page: "/admin/orders", cap: "deliveries.write", help: "livrer",
    text: { fr: "Astuce : cochez plusieurs commandes prêtes, puis «Planifier la livraison» les prévoit ensemble.", en: "Tip: tick several ready orders, then “Plan the delivery” plans them together." },
  },
  {
    id: "production", page: "/admin/production", cap: "sales.write", help: "fabriquer",
    text: { fr: "Astuce : «Lancer» et «Marquer prête» font avancer une commande depuis la liste, sans ouvrir sa page.", en: "Tip: “Start” and “Mark ready” move an order on from the list, without opening its page." },
  },
  {
    id: "clients", page: "/admin/clients", cap: "sales.read", help: "se-reperer",
    text: { fr: "Astuce : filtrez la liste, puis «Enregistrer la vue». Elle se range dans le menu, sous sa page, pour la retrouver en un clic.", en: "Tip: filter the list, then “Save the view”. It goes in the menu, under its page, one click away." },
  },
  {
    id: "stock", page: "/admin/stock", cap: "stock.move", help: "stock",
    text: { fr: "Astuce : une fois par mois, «Compter» ce qui est sur les étagères garde le stock juste.", en: "Tip: once a month, “Count” what is on the shelves to keep the stock right." },
  },
  {
    id: "produits", page: "/admin/produits", cap: "catalogue.write", help: "nouveau-produit",
    text: { fr: "Astuce : sous les photos d'un produit, « Une photo pour chaque aspect » dit lesquelles manquent, et «Exporter la liste» la donne pour la séance photo.", en: "Tip: under a product's photos, “A photo for every look” says which are missing, and “Export the list” gives them for the photo shoot." },
  },
  {
    id: "agenda", page: "/admin/calendar", cap: "sales.write", help: "rendez-vous",
    text: { fr: "Astuce : «Ajouter un rendez-vous» pour une prise de mesures chez le client ou une visite au showroom.", en: "Tip: “Add an appointment” for a measuring visit at the client's or a showroom visit." },
  },
];

/** the tip for this page, if this person has not seen it yet and may use what it says */
export function hintFor(path: string, role: Role, seen: readonly string[], { phone }: { phone: boolean }): Hint | null {
  return HINTS.find((h) => h.page === path && (!h.cap || can(role, h.cap)) && !(h.desk && phone) && !seen.includes(`hint:${h.id}`)) ?? null;
}

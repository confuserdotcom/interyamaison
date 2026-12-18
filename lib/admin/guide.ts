import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

/**
 * The set-up guide on *Aujourd'hui* (CON-310, step 2), as Shopify's: a short list of first things to
 * do, each with why, one button to the page where it is done, and the help article that explains
 * it. A task ticks itself from what the atelier has really done (never from a click on the guide),
 * and practice data never counts. Pure: the page reads the facts, this decides what to show.
 */
type T = { fr: string; en: string };

/** what has been done, read by the page; practice ("démo") clients and materials left out */
export type GuideFacts = {
  /** someone saved the atelier's details in Réglages at least once */
  detailsSaved: boolean;
  /** the invoices' legal details (ICE, IF, RC, patente) are filled in */
  invoicingReady: boolean;
  /** people with access, this one included */
  teamSize: number;
  liveProducts: number;
  materials: number;
  /** requests the atelier has answered at least once */
  answered: number;
  quotes: number;
  orders: number;
  deliveries: number;
  stepsDone: number;
  stockCounts: number;
};

export type GuideTask = {
  id: string;
  title: T;
  why: T;
  /** where it is done */
  href: string;
  /** the help article that explains it (lib/admin/help/articles.ts) */
  help?: string;
  cap?: Cap;
  /** the one fact it reads, so the page asks the database only what this person's guide needs */
  fact: keyof GuideFacts;
  done: (f: GuideFacts) => boolean;
};


/** the owner's and the manager's list: the atelier set up, then a first sale followed end to end */
const SETUP: GuideTask[] = [
  {
    id: "coordonnees", cap: "company.manage",
    title: { fr: "Vérifiez les coordonnées de l'atelier", en: "Check the workshop's details" },
    why: { fr: "Le téléphone, l'adresse et les horaires que les clients voient sur le site.", en: "The phone, address and opening hours clients see on the website." },
    href: "/admin/settings",
    fact: "detailsSaved", done: (f) => f.detailsSaved,
  },
  {
    id: "factures", cap: "invoices.write",
    title: { fr: "Remplissez les mentions légales des factures", en: "Fill in the invoices' legal details" },
    why: { fr: "ICE, IF, RC et patente : sans elles, l'admin ne fait pas de facture.", en: "ICE, IF, RC and patente: without them, the admin makes no invoice." },
    href: "/admin/settings/billing", help: "facturer",
    fact: "invoicingReady", done: (f) => f.invoicingReady,
  },
  {
    id: "equipe", cap: "users.manage",
    title: { fr: "Invitez votre équipe", en: "Invite your team" },
    why: { fr: "Chacun son accès, avec le rôle qui lui va : l'atelier ne voit pas les marges.", en: "Each person their own access, with the right role: the workshop does not see margins." },
    href: "/admin/settings/users", help: "inviter",
    fact: "teamSize", done: (f) => f.teamSize > 1,
  },
  {
    id: "produit", cap: "catalogue.write",
    title: { fr: "Mettez un produit en ligne", en: "Put a product on sale" },
    why: { fr: "Ses tailles, ses prix et ses photos : c'est ce que les clients achètent sur le site.", en: "Its sizes, prices and photos: this is what clients buy on the website." },
    href: "/admin/produits", help: "nouveau-produit",
    fact: "liveProducts", done: (f) => f.liveProducts > 0,
  },
  {
    id: "materiaux", cap: "purchasing.write",
    title: { fr: "Ajoutez vos matériaux", en: "Add your materials" },
    why: { fr: "Le verre, les cadres, les LED : chaque commande réservera ce qu'elle utilise, et l'admin prévient avant qu'il en manque.", en: "Glass, frames, LEDs: each order reserves what it uses, and the admin warns before anything runs out." },
    href: "/admin/stock", help: "stock",
    fact: "materials", done: (f) => f.materials > 0,
  },
  {
    id: "vente", cap: "sales.write",
    title: { fr: "Suivez une demande jusqu'à la commande", en: "Follow a request to an order" },
    why: { fr: "Répondre, faire le devis, le faire accepter : le chemin de chaque vente.", en: "Reply, quote, get it accepted: the path of every sale." },
    href: "/admin/requests", help: "demande-du-site",
    fact: "orders", done: (f) => f.orders > 0,
  },
];

/** the workshop team's list: the three moves of their day */
const STAFF: GuideTask[] = [
  {
    id: "repondre", cap: "sales.write",
    title: { fr: "Répondez à une demande", en: "Reply to a request" },
    why: { fr: "Les demandes du site arrivent dans la boîte : une réponse le jour même compte.", en: "Website requests land in the inbox: a reply the same day counts." },
    href: "/admin/requests", help: "demande-du-site",
    fact: "answered", done: (f) => f.answered > 0,
  },
  {
    id: "devis", cap: "sales.write",
    title: { fr: "Faites un devis", en: "Make a quote" },
    why: { fr: "Il part de ce que le client a dessiné : il ne reste qu'à mettre les prix.", en: "It starts from what the client drew: you only add the prices." },
    href: "/admin/quotes", help: "devis-accepte",
    fact: "quotes", done: (f) => f.quotes > 0,
  },
  {
    id: "livraison", cap: "deliveries.write",
    title: { fr: "Planifiez une livraison", en: "Plan a delivery" },
    why: { fr: "Le jour, l'adresse, la camionnette ou un coursier : le client est prévenu.", en: "The day, the address, the van or a courier: the client is told." },
    href: "/admin/deliveries", help: "livrer",
    fact: "deliveries", done: (f) => f.deliveries > 0,
  },
];

/** the artisan's list: the workshop and the shelves */
const WORKSHOP: GuideTask[] = [
  {
    id: "etape", cap: "production.work",
    title: { fr: "Cochez une étape de fabrication", en: "Tick a making step" },
    why: { fr: "Le client voit l'avancement sur son lien, et le stock se met à jour à la découpe.", en: "The client sees the progress on their link, and stock updates at cutting." },
    href: "/admin/production", help: "fabriquer",
    fact: "stepsDone", done: (f) => f.stepsDone > 0,
  },
  {
    id: "inventaire", cap: "stock.move",
    title: { fr: "Faites un inventaire", en: "Count the stock" },
    why: { fr: "Compter ce qu'il y a vraiment sur les étagères garde le stock juste.", en: "Counting what is really on the shelves keeps the stock right." },
    href: "/admin/stock", help: "stock",
    fact: "stockCounts", done: (f) => f.stockCounts > 0,
  },
];

// phone alerts are not a task here: Aujourd'hui already asks for them until a device is on.
// The accountant reads; there is nothing to set up, so no guide.
const LISTS: Record<Role, GuideTask[]> = { owner: SETUP, manager: SETUP, staff: STAFF, artisan: WORKSHOP, accountant: [] };

export type GuideRow = Omit<GuideTask, "done" | "cap" | "fact"> & { done: boolean };

const allowed = (role: Role) => LISTS[role].filter((x) => !x.cap || can(role, x.cap));

/** the facts this person's guide reads: the page asks for these only */
export const factsFor = (role: Role): (keyof GuideFacts)[] => [...new Set(allowed(role).map((x) => x.fact))];
/** `finished`: the title once every task is done */
export type Guide = { title: T; finished: T; rows: GuideRow[]; done: number; total: number; next: string | null };

/**
 * The guide for this person: their role's tasks they may do, each done or not, and the first one
 * left (its button is the main one). Null when there is nothing to guide.
 */
export function guideFor(role: Role, f: GuideFacts): Guide | null {
  const rows = allowed(role).map(({ done, cap: _cap, fact: _fact, ...x }) => ({ ...x, done: done(f) }));
  if (!rows.length) return null;
  const setup = role === "owner" || role === "manager";
  return {
    title: setup ? { fr: "Préparez votre atelier", en: "Set up your workshop" } : { fr: "Bien démarrer", en: "Getting started" },
    finished: setup ? { fr: "Votre atelier est prêt", en: "Your workshop is ready" } : { fr: "Vous êtes prêt", en: "You're all set" },
    rows,
    done: rows.filter((r) => r.done).length,
    total: rows.length,
    next: rows.find((r) => !r.done)?.id ?? null,
  };
}

/**
 * What a person chose about the onboarding, kept on their own row (admin_prefs.onboarding):
 * whether they hid the guide, and what they have already seen ("tour:journee", "hint:devis").
 */
export type Onboarding = { guideHidden: boolean; seen: string[] };

/** how many seen marks are kept: far more than there are tips, so the row stays small */
export const SEEN_MAX = 60;
const MARK = /^(tour|hint):[a-z0-9-]{1,40}$/;

/** reads the stored value; anything unexpected counts as "nothing chosen yet" */
export function parseOnboarding(x: unknown): Onboarding {
  const o = x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
  const seen = Array.isArray(o.seen) ? [...new Set(o.seen.filter((s): s is string => typeof s === "string" && MARK.test(s)))].slice(0, SEEN_MAX) : [];
  return { guideHidden: o.guideHidden === true, seen };
}

/** a choice applied: the guide hidden or shown, a mark added once; what was stored and is unknown is dropped */
export function withOnboarding(now: Onboarding, change: { guideHidden?: boolean; seen?: string }): Onboarding {
  const seen = change.seen && MARK.test(change.seen) && !now.seen.includes(change.seen) ? [...now.seen, change.seen].slice(-SEEN_MAX) : now.seen;
  return { guideHidden: change.guideHidden ?? now.guideHidden, seen };
}

import { type T, fr } from "@/lib/admin/i18n/core";
import { formatDay } from "@/lib/admin/time";
import type { Card } from "./core";

/**
 * How a tool's rows are drawn (CON-335). The model reads short English column names; the person
 * reads the same facts in their language, a few per row, with the record one tap away. Pure.
 */

export const TITLE: Record<string, string> = {
  request: fr("Demandes"), quote: fr("Devis"), order: fr("Commandes"), client: fr("Clients"), shop_order: fr("Commandes du site"),
  delivery: fr("Livraisons"), visit: fr("Rendez-vous"), product: fr("Produits"), material: fr("Matériaux"), supplier: fr("Fournisseurs"),
  purchase: fr("Commandes fournisseurs"), invoice: fr("Factures"), case: fr("Dossiers SAV"), review: fr("Avis"),
  search: fr("Résultats"), today: fr("À faire aujourd'hui"),
};

/** the model's column names in the person's words; a column missing here is not shown */
export const HEAD: Record<string, string> = {
  client: fr("Client"), name: fr("Nom"), who: fr("Client"), supplier: fr("Fournisseur"), status: fr("Statut"), source: fr("Origine"),
  subject: fr("Sujet"), city: fr("Ville"), received: fr("Reçu le"), "first reply": fr("Première réponse"), total: fr("Total"),
  sent: fr("Envoyé le"), "valid until": fr("Valable jusqu'au"), "left to pay": fr("Reste à payer"), "promised for": fr("Promis pour le"),
  created: fr("Créé le"), kind: fr("Type"), since: fr("Depuis le"), payment: fr("Paiement"), order: fr("Commande"), how: fr("Moyen"),
  "planned for": fr("Prévu le"), slot: fr("Créneau"), install: fr("Pose"), what: fr("Objet"), day: fr("Jour"), request: fr("Demande"),
  family: fr("Famille"), variant: fr("Variante"), free: fr("Disponible"), minimum: fr("Minimum"), unit: fr("Unité"),
  "days to deliver": fr("Délai en jours"), expected: fr("Attendu le"), issued: fr("Émis le"), "total with VAT": fr("Total TTC"),
  problem: fr("Problème"), opened: fr("Ouvert le"), "warranty until": fr("Garantie jusqu'au"), stars: fr("Note"), detail: fr("Détail"),
};

/** words the tools write in English, or as a key */
const WORD: Record<string, string> = {
  yes: fr("oui"), no: fr("non"), none: fr("aucune"), late: fr("En retard"), today: fr("Aujourd'hui"), soon: fr("Bientôt"), agenda: fr("Agenda"),
};
/** what a search hit is, one of it */
const ONE: Record<string, string> = {
  client: fr("Client"), request: fr("Demande"), quote: fr("Devis"), order: fr("Commande"), material: fr("Matériau"), supplier: fr("Fournisseur"),
};

/** the two or three facts that matter in a list, most useful first; otherwise the first three */
const FACTS: Record<string, string[]> = {
  request: ["subject", "city", "received"], quote: ["total", "valid until"], order: ["promised for", "left to pay"], shop_order: ["total", "payment", "created"],
  delivery: ["planned for", "slot", "city"], visit: ["what", "day", "city"], material: ["variant", "free", "minimum"], purchase: ["expected", "sent"],
  invoice: ["kind", "total with VAT", "issued"], case: ["problem", "order", "opened"], review: ["stars", "order", "received"], today: ["what", "detail"], search: ["detail"],
};
const NAMES = ["client", "name", "who", "supplier"];
/** a sentence needs no label in front of it */
const BARE = new Set(["what", "detail", "subject", "city", "kind", "problem", "variant", "slot"]);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const say = (v: string, t: T) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDay(v) : t(WORD[v] ?? v));

export type RowView = { key: string; href: string; name: string; ref: string | null; status: string | null; late: boolean; facts: string[] };
type List = Extract<Card, { type: "list" }>;
type Record_ = Extract<Card, { type: "record" }>;

export function rowView(card: Pick<List, "kind" | "heads">, row: List["rows"][number], t: T): RowView {
  const at = (h: string) => { const i = card.heads.indexOf(h); return i < 0 ? "" : row.cells[i] ?? ""; };
  const name = NAMES.map(at).find(Boolean) ?? "";
  const ref = UUID.test(row.ref) || card.kind === "today" || card.kind === "product" ? null : row.ref;
  const chosen = FACTS[card.kind] ?? card.heads.filter((h) => h !== "ref" && h !== "status" && !NAMES.includes(h)).slice(0, 3);
  const facts = chosen.filter((h) => at(h)).map((h) => (BARE.has(h) ? say(at(h), t) : t("{label} : {value}", { label: t(HEAD[h] ?? h), value: say(at(h), t) })));
  const state = card.kind === "today" ? at("when") : card.kind === "search" ? at("kind") : at("status");
  return {
    key: `${row.href}#${row.ref}`, href: row.href, name: name || ref || t(TITLE[card.kind] ?? ""), ref: name ? ref : null,
    status: state ? (card.kind === "search" ? t(ONE[state] ?? state) : say(state, t)) : null, late: state === "late", facts,
  };
}

/** a record's own facts; the longer lines written for the model stay out, the record's page has them */
export function recordLines(card: Record_, t: T): { label: string; value: string }[] {
  return card.lines.filter(([h, v]) => HEAD[h] && v && !NAMES.includes(h) && h !== "status").map(([h, v]) => ({ label: t(HEAD[h]), value: say(v, t) }));
}
export const recordName = (card: Record_): string => NAMES.map((n) => card.lines.find(([h]) => h === n)?.[1]).find(Boolean) ?? card.ref;
export const recordRef = (card: Record_): string | null => (UUID.test(card.ref) || recordName(card) === card.ref ? null : card.ref);
export const recordStatus = (card: Record_, t: T): string | null => { const s = card.lines.find(([h]) => h === "status")?.[1]; return s ? say(s, t) : null; };

/** questions answered by a command, with no call to a model; `cap` hides the ones a role cannot read */
export const CHIPS = [
  { id: "today", label: fr("Aujourd'hui"), tool: "today", input: {}, cap: "team" },
  { id: "requests", label: fr("Demandes en attente"), tool: "list", input: { kind: "request", status: "new" }, cap: "sales.read" },
  { id: "late", label: fr("Commandes en retard"), tool: "list", input: { kind: "order", late: true }, cap: "sales.read" },
] as const;

/** the readings a person may ask for themselves, from a chip, "show more" or a past conversation */
export const READINGS = new Set(["find", "get", "list", "today"]);

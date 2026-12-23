import { fr } from "./i18n/core";

/**
 * The change history (`activity`), in the words of the page that shows it (CON-332): how a change
 * was made, what kind of record it touched, and how to name and open that record.
 */

/** how a change was made: the database knows the same four (`activity_via_known`) */
export const VIAS = ["screen", "assistant", "mcp", "system"] as const;
export type Via = (typeof VIAS)[number];

/** the request header the database reads it from (`log_activity`) */
export const VIA_HEADER = "x-interya-via";

/** the small tag next to a change; one made on a screen has none, since most are */
export const VIA_TAG: Record<string, string | undefined> = {
  assistant: fr("via l'assistant"),
  mcp: fr("via l'app Claude"),
  system: fr("automatique"),
};

export const ACTION: Record<string, string> = { insert: fr("Ajout"), update: fr("Modification"), delete: fr("Suppression") };

/** every table with a history; history.test.ts fails when a migration adds one that is not here */
export const RECORD: Record<string, string> = {
  profiles: fr("Membre de l'équipe"),
  "auth.mfa_factors": fr("Code de sécurité"),
  business_facts: fr("Fiche de l'atelier"),
  clients: fr("Client"),
  requests: fr("Demande"),
  request_events: fr("Suivi d'une demande"),
  quotes: fr("Devis"),
  quote_lines: fr("Ligne de devis"),
  orders: fr("Commande"),
  order_items: fr("Article d'une commande"),
  order_events: fr("Suivi d'une commande"),
  order_photos: fr("Photo d'une commande"),
  payments: fr("Paiement"),
  payment_links: fr("Lien de paiement"),
  client_links: fr("Lien de suivi du client"),
  production_steps: fr("Étape de fabrication"),
  deliveries: fr("Livraison"),
  appointments: fr("Visite"),
  appointment_photos: fr("Photo d'une visite"),
  suppliers: fr("Fournisseur"),
  materials: fr("Matière"),
  reservations: fr("Réservation de stock"),
  purchase_orders: fr("Commande fournisseur"),
  purchase_lines: fr("Ligne de commande fournisseur"),
  automations: fr("Automatisation"),
  reviews: fr("Avis d'un client"),
  products: fr("Produit"),
  shop_settings: fr("Réglages de la boutique"),
  shop_orders: fr("Commande du site"),
  invoice_settings: fr("Réglages de facturation"),
  assistant_settings: fr("Réglages de l'assistant"),
  invoices: fr("Facture"),
  gallery_photos: fr("Photo de la galerie"),
  journal_articles: fr("Article du journal"),
  ai_prompts: fr("Texte de l'IA"),
  aftersales_cases: fr("Dossier SAV"),
  promotions: fr("Promotion"),
  promotion_limits: fr("Limites des promotions"),
};

/** the fields a record may be named by, best first: a number the team knows, then a name */
const NAME_FIELDS = ["number", "full_name", "name", "title_fr", "label"] as const;
const SIDES = ["after", "before"] as const;

/** the columns the page reads: the record's name only, never the whole before and after */
export const HISTORY_COLS = `id, at, actor, table_name, row_id, action, via, ${SIDES.flatMap((s) => NAME_FIELDS.map((f) => `${s}_${f}:${s}->>${f}`)).join(", ")}`;

export type HistoryRow = {
  id: number; at: string; actor: string | null; table_name: string; row_id: string; action: string; via: string;
} & Partial<Record<`${(typeof SIDES)[number]}_${(typeof NAME_FIELDS)[number]}`, string | null>>;

/** what the record is called: as it is after the change, or as it was when it was deleted */
export function recordName(row: HistoryRow): string {
  for (const side of SIDES) for (const f of NAME_FIELDS) {
    const v = row[`${side}_${f}`]?.trim();
    if (v) return v;
  }
  return "";
}

const BY_NUMBER: Record<string, string> = { requests: "requests", quotes: "quotes", orders: "orders", invoices: "invoices" };
const BY_ID: Record<string, string> = { clients: "clients", materials: "stock" };

/** the record's own page, when it has one and still exists */
export function recordHref(row: HistoryRow): string | null {
  if (row.action === "delete") return null;
  const number = row.after_number;
  if (row.table_name in BY_NUMBER) return number ? `/admin/${BY_NUMBER[row.table_name]}/${encodeURIComponent(number)}` : null;
  return row.table_name in BY_ID ? `/admin/${BY_ID[row.table_name]}/${encodeURIComponent(row.row_id)}` : null;
}

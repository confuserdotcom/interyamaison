import { fr } from "@/lib/admin/i18n/core";
// Purchase orders to suppliers and the stock count: labels, what the forms send, and what to order.
// Pure, no database.

import { parseMAD } from "@/lib/money";
import { type Need, type Unit, parseQty, qtyLabel } from "./bom";

export const PURCHASE_STATUS = {
  draft: fr("Brouillon"), sent: fr("Envoyé"), partial: fr("Reçu en partie"), received: fr("Reçu"), cancelled: fr("Annulé"),
} as const;
export type PurchaseStatus = keyof typeof PURCHASE_STATUS;
export const isPurchaseStatus = (v: unknown): v is PurchaseStatus => typeof v === "string" && v in PURCHASE_STATUS;
export const purchasePill = (s: PurchaseStatus) =>
  s === "received" ? "pill pill-ok" : s === "cancelled" ? "pill pill-bad" : s === "draft" ? "pill" : "pill pill-brass";

export const PURCHASE_NUMBER = /^BC-\d{4}-\d{4,}$/;

export type LineIn = { material: string; qty: string; cost: string };
export type LineOut = { material: string; qty: number; cost_c: number | null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** the typed lines of a purchase form; empty rows are skipped, one material per order */
export function parseLines(rows: LineIn[]): { lines: LineOut[] } | { error: string; row?: number } {
  const out: LineOut[] = [];
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    if (!r.material && !r.qty.trim() && !r.cost.trim()) continue;
    if (!UUID.test(r.material)) return { error: fr("Choisissez le matériau de chaque ligne."), row: i };
    if (seen.has(r.material)) return { error: fr("Un matériau apparaît deux fois : regroupez les quantités sur une ligne."), row: i };
    seen.add(r.material);
    const q = parseQty(r.qty);
    if (!q) return { error: fr("Écrivez une quantité, par exemple 10 ou 2,5."), row: i };
    let c: number | null = null;
    if (r.cost.trim()) {
      c = parseMAD(r.cost);
      if (c === null) return { error: fr("Écrivez le prix à l'unité, par exemple 180 ou 180,50."), row: i };
    }
    out.push({ material: r.material, qty: q, cost_c: c });
  }
  if (!out.length) return { error: fr("Ajoutez au moins une ligne.") };
  if (out.length > 100) return { error: fr("100 lignes au plus par bon.") };
  return { lines: out };
}

/** what to order for a material under its minimum: back up to twice the minimum, rounded up */
export function toOrder(m: { available: number; min_qty: number; unit: Unit }): number {
  const want = Math.max(0, m.min_qty * 2 - m.available);
  if (want <= 0) return 0;
  return m.unit === "piece" ? Math.ceil(want) : Math.ceil(want * 2) / 2;
}

/** total of the lines that have a price, and how many don't */
export function purchaseTotal(lines: { qty: number; unit_cost_c: number | null }[]): { total_c: number; unpriced: number } {
  let total_c = 0, unpriced = 0;
  for (const l of lines) {
    if (l.unit_cost_c == null) unpriced++;
    else total_c += Math.round(l.qty * l.unit_cost_c);
  }
  return { total_c, unpriced };
}

/** what is left to receive on a line, never below zero */
export const remaining = (l: { qty: number; received_qty: number }) => Math.max(0, Math.round((l.qty - l.received_qty) * 1000) / 1000);

/** the text sent with the PDF by WhatsApp or e-mail: quantities only, the prices are in the PDF */
export function purchaseMessage(p: {
  number: string; supplier: string; atelier: string; expectedOn: string | null; note: string | null;
  lines: { name: string; qty: number; unit: Unit }[];
}): { subject: string; text: string } {
  const day = p.expectedOn ? p.expectedOn.split("-").reverse().join("/") : null;
  const text = [
    `Bonjour ${p.supplier},`,
    "",
    `Voici notre bon de commande ${p.number} :`,
    ...p.lines.map((l) => `- ${l.name} : ${qtyLabel(l.qty, l.unit)}`),
    ...(day ? ["", `Livraison souhaitée le ${day}.`] : []),
    ...(p.note ? ["", p.note] : []),
    "",
    "Merci de nous confirmer le délai et le prix.",
    p.atelier,
  ].join("\n");
  return { subject: `Bon de commande ${p.number} - ${p.atelier}`, text };
}

export function purchaseRefusal(e: { message?: string } | null | undefined): string {
  switch (e?.message) {
    case "manager_only": return fr("Seul le gérant peut faire cela.");
    case "stale": return fr("Quelqu'un vient de modifier ce bon. Rechargez la page, puis refaites votre changement.");
    case "supplier_needed": return fr("Choisissez le fournisseur.");
    case "lines_needed": return fr("Ajoutez au moins une ligne.");
    case "bad_lines": return fr("Une ligne n'est pas valable : un matériau a peut-être été archivé. Rechargez la page.");
    case "bad_qty": return fr("Une quantité n'est pas valable.");
    case "bad_cost": return fr("Un prix n'est pas valable.");
    case "not_draft": return fr("Ce bon est déjà envoyé : il ne se modifie plus.");
    case "purchase_closed": return fr("Ce bon est reçu ou annulé.");
    case "nothing_received": return fr("Écrivez au moins une quantité reçue.");
    case "reason_needed": return fr("Écrivez la raison : elle reste dans l'historique.");
    case "nothing_counted": return fr("Écrivez au moins une quantité comptée.");
    case "not_found": return fr("Cette fiche n'existe plus. Rechargez la page.");
    case "bad_purchase": return fr("Une valeur n'est pas valable. Vérifiez la date et la note.");
    default: return fr("Ça n'a pas marché. Réessayez dans un instant.");
  }
}

// Quote check --------------------------------------------------------------------------------

export type StockRow = { kind: string; variant: string | null; name: string; unit: Unit; available: number; lead_days: number | null; supplier_name: string | null };
export type StockGap = { need: Need; material: StockRow | null; short: number };

/**
 * Whether the stock covers what a quote's mirrors use. A need with no material in the list,
 * or more than is free, is a gap. Lead time: the longest supplier delay among the gaps.
 */
export function checkStock(needs: Need[], rows: StockRow[]): { enough: boolean; gaps: StockGap[]; leadDays: number | null; unknown: number } {
  const gaps: StockGap[] = [];
  for (const n of needs) {
    const m = rows.find((r) => r.kind === n.kind && (r.variant ?? "") === (n.variant ?? "")) ?? null;
    const free = m ? Math.max(0, m.available) : 0;
    if (!m || free < n.qty) gaps.push({ need: n, material: m, short: Math.round((n.qty - free) * 1000) / 1000 });
  }
  const leads = gaps.map((g) => g.material?.lead_days).filter((d): d is number => typeof d === "number");
  return {
    enough: gaps.length === 0,
    gaps,
    leadDays: leads.length ? Math.max(...leads) : null,
    unknown: gaps.filter((g) => !g.material || g.material.lead_days == null).length,
  };
}

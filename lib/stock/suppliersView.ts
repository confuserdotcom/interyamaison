// The Suppliers list as a view (CON-175, ADR 0007). What a supplier supplies and when the atelier
// last bought from them are not stored: both are worked out here from the materials and the
// purchase orders, so they cannot drift. Pure, so it is tested.

import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { matchesSearch } from "@/lib/admin/listMatch";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { MATERIAL_KINDS, type MaterialKind } from "./bom";
import type { PurchaseStatus } from "./purchase";

export const SUPPLIER_STATES = ["active", "inactive"] as const;
export type SupplierState = (typeof SUPPLIER_STATES)[number];

export const SUPPLIER_LABEL = {
  fields: { supplies: fr("Fournit"), state: fr("État") },
  state: { active: fr("Actifs"), inactive: fr("Inactifs") } satisfies Record<SupplierState, string>,
};

export const suppliersView = defineView({
  layouts: ["list"],
  filters: { supplies: z.enum(MATERIAL_KINDS), state: z.enum(SUPPLIER_STATES) },
  sorts: ["name", "last"],
  groups: ["state"],
  defaults: { view: "list", sort: "name", group: "state" },
});

export type SupplierRow = { id: string; version: number; name: string; phone: string | null; email: string | null; lead_days: number | null; note: string | null; active: boolean };
/** a material in use and who it usually comes from */
export type SuppliedMaterial = { kind: MaterialKind; supplier_id: string | null };
export type PurchaseRow = { id: string; supplier_id: string; status: PurchaseStatus; sent_at: string | null; created_at: string };
export type PurchaseLineRow = { purchase_id: string; kind: MaterialKind; received_qty: number };

export type SupplierItem = SupplierRow & {
  state: SupplierState;
  /** kinds of material: those that name this supplier, and those bought from them */
  supplies: MaterialKind[];
  /** materials in use that name this supplier: what their link to Stock opens */
  materials: number;
  /** when the newest purchase order was sent */
  last: string | null;
};

/**
 * A draft is not a purchase yet. A cancelled order is one only if part of it had arrived: the
 * rest was cancelled, what came in stays in stock.
 */
export function buildSuppliers(
  suppliers: readonly SupplierRow[],
  materials: readonly SuppliedMaterial[],
  purchases: readonly PurchaseRow[],
  lines: readonly PurchaseLineRow[],
): SupplierItem[] {
  const arrived = new Set(lines.filter((l) => Number(l.received_qty) > 0).map((l) => l.purchase_id));
  const bought = new Map(purchases.filter((p) => p.status !== "draft" && (p.status !== "cancelled" || arrived.has(p.id))).map((p) => [p.id, p]));

  const kinds = new Map<string, Set<MaterialKind>>();
  const add = (supplier: string, kind: MaterialKind) => kinds.set(supplier, (kinds.get(supplier) ?? new Set<MaterialKind>()).add(kind));
  const count = new Map<string, number>();
  for (const m of materials) {
    if (!m.supplier_id) continue;
    add(m.supplier_id, m.kind);
    count.set(m.supplier_id, (count.get(m.supplier_id) ?? 0) + 1);
  }
  for (const l of lines) {
    const p = bought.get(l.purchase_id);
    if (p && (p.status !== "cancelled" || Number(l.received_qty) > 0)) add(p.supplier_id, l.kind);
  }
  const last = new Map<string, string>();
  for (const p of bought.values()) {
    const at = p.sent_at ?? p.created_at;
    if (at > (last.get(p.supplier_id) ?? "")) last.set(p.supplier_id, at);
  }
  return suppliers.map((s) => ({
    ...s,
    state: s.active ? "active" : "inactive",
    supplies: MATERIAL_KINDS.filter((k) => kinds.get(s.id)?.has(k)),
    materials: count.get(s.id) ?? 0,
    last: last.get(s.id) ?? null,
  }));
}

const byName = (a: SupplierItem, b: SupplierItem) => a.name.localeCompare(b.name, "fr", { numeric: true }) || (a.id < b.id ? -1 : 1);

export function selectSuppliers(items: readonly SupplierItem[], query: ViewQuery): SupplierItem[] {
  const { supplies, state } = query.f;
  const sign = query.sort.dir === "asc" ? 1 : -1;
  return items
    .filter((s) => matchesSearch(query.q, [s.name], s.phone) && (!state || state.includes(s.state)) && (!supplies || s.supplies.some((k) => supplies.includes(k))))
    .sort((a, b) => {
      if (query.sort.key !== "last") return sign * byName(a, b);
      if (a.last === b.last) return byName(a, b);
      // nobody bought from them yet: at the end whichever way
      if (!a.last) return 1;
      if (!b.last) return -1;
      return sign * (a.last < b.last ? -1 : 1);
    });
}

export type SupplierSection = { key: string; rows: SupplierItem[] };

export function groupSuppliers(items: readonly SupplierItem[], group: string | null): SupplierSection[] {
  if (group !== "state") return [{ key: "all", rows: [...items] }];
  return SUPPLIER_STATES.map((key) => ({ key, rows: items.filter((s) => s.state === key) })).filter((s) => s.rows.length > 0);
}

/** links from before the view (`?tab=`, `?after=` pages); null when the address is already in the new form */
export function legacySuppliersQuery(sp: Record<string, string | string[] | undefined>): string | null {
  if (sp.tab === undefined && sp.after === undefined) return null;
  const { defaults, defaultSort } = suppliersView;
  const f = { state: [sp.tab === "inactive" ? "inactive" : "active"] };
  return writeView(suppliersView, { view: defaults.view, q: typeof sp.q === "string" ? sp.q : "", f, sort: defaultSort, group: defaults.group });
}

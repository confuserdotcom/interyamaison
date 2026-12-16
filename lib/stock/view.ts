// The Stock list as a view (CON-175, ADR 0007): filter, search, sort and group in the address,
// worked out here on plain rows. Same shape as Orders (`lib/orders/view.ts`). Pure, so it is tested.

import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { matchesSearch } from "@/lib/admin/listMatch";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { MATERIAL_KINDS, type MaterialKind, type Unit, isKind } from "./bom";

/** against the reorder level (`min_qty`); an archived material has none, it is out of use */
export const LEVELS = ["low", "ok", "archived"] as const;
export type Level = (typeof LEVELS)[number];

export const STOCK_LABEL = {
  fields: { level: fr("Niveau"), kind: fr("Type"), supplier: fr("Fournisseur") },
  level: { low: fr("Sous le minimum"), ok: fr("Au-dessus du minimum"), archived: fr("Archivés") } satisfies Record<Level, string>,
  noSupplier: fr("Sans fournisseur"),
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const stockView = defineView({
  layouts: ["list"],
  filters: {
    level: z.enum(LEVELS),
    kind: z.enum(MATERIAL_KINDS),
    supplier: z.union([z.literal("none"), z.string().regex(UUID)]),
  },
  sorts: ["name", "left"],
  groups: ["level", "kind", "supplier"],
  // what must be ordered comes first, as before the views (CON-75)
  defaults: { view: "list", sort: "name", group: "level" },
});

/** a row of `material_list`, as the page reads it */
export type MaterialRow = {
  id: string; name: string; kind: MaterialKind; variant: string | null; unit: Unit; min_qty: number; reserved: number;
  available: number; low: boolean; active: boolean; version: number; supplier_id: string | null; supplier_name: string | null;
};

export type MaterialItem = {
  id: string; version: number; name: string; kind: MaterialKind; variant: string | null; unit: Unit;
  level: Level;
  /** free to use: on the shelf, less what orders hold */
  left: number;
  min: number;
  reserved: number;
  supplierId: string | null;
  supplier: string | null;
};

export const toMaterial = (r: MaterialRow): MaterialItem => ({
  id: r.id, version: r.version, name: r.name, kind: r.kind, variant: r.variant, unit: r.unit,
  level: !r.active ? "archived" : r.low ? "low" : "ok",
  left: Number(r.available), min: Number(r.min_qty), reserved: Number(r.reserved),
  supplierId: r.supplier_id, supplier: r.supplier_name,
});

const FACT: Record<string, (m: MaterialItem) => string> = {
  level: (m) => m.level,
  kind: (m) => m.kind,
  supplier: (m) => m.supplierId ?? "none",
};

const byName = (a: MaterialItem, b: MaterialItem) => a.name.localeCompare(b.name, "fr", { numeric: true }) || (a.id < b.id ? -1 : 1);

/**
 * Filtered and sorted. Archived materials show only when asked for by their level. `keep` is the
 * material someone just received, corrected or counted (`?vu=`): it stays in view although it may
 * have left the filter, so the person sees what their change did.
 */
export function selectMaterials(items: readonly MaterialItem[], query: ViewQuery, keep?: string): MaterialItem[] {
  const passes = (m: MaterialItem) =>
    (m.level !== "archived" || !!query.f.level?.includes("archived")) &&
    matchesSearch(query.q, [m.name, m.supplier]) &&
    Object.entries(query.f).every(([k, vs]) => !FACT[k] || vs.includes(FACT[k](m)));
  const sign = query.sort.dir === "asc" ? 1 : -1;
  return items
    .filter((m) => m.id === keep || passes(m))
    .sort((a, b) => (query.sort.key === "left" ? sign * (a.left - b.left) || byName(a, b) : sign * byName(a, b)));
}

export type MaterialSection = { key: string; rows: MaterialItem[] };

/** levels and kinds in their own order, suppliers by name with "none" last; empty ones left out */
export function groupMaterials(items: readonly MaterialItem[], group: string | null): MaterialSection[] {
  const fact = group ? FACT[group] : undefined;
  if (!fact) return [{ key: "all", rows: [...items] }];
  const by = new Map<string, MaterialItem[]>();
  for (const m of items) {
    const rows = by.get(fact(m));
    if (rows) rows.push(m);
    else by.set(fact(m), [m]);
  }
  const sections = [...by].map(([key, rows]) => ({ key, rows }));
  if (group === "supplier") {
    const name = (s: MaterialSection) => s.rows[0].supplier ?? "";
    return sections.sort((a, b) => Number(a.key === "none") - Number(b.key === "none") || name(a).localeCompare(name(b), "fr") || (a.key < b.key ? -1 : 1));
  }
  const order: readonly string[] = group === "level" ? LEVELS : MATERIAL_KINDS;
  return sections.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

/** every supplier that has a material, by name, for the filter's values and chips */
export function supplierOptions(items: readonly MaterialItem[]): { value: string; label: string }[] {
  const names = new Map<string, string>();
  for (const m of items) if (m.supplierId) names.set(m.supplierId, m.supplier ?? "");
  return [...names].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "fr"));
}

/**
 * Links from before the view (`?tab=`, `?type=`, the older `?archives=1`, and `?after=` pages) become
 * the same filters. Returns the new query string, or null when the address is already in the new form.
 */
export function legacyStockQuery(sp: Record<string, string | string[] | undefined>): string | null {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  if (["tab", "type", "archives", "after"].every((k) => sp[k] === undefined)) return null;
  const f: Record<string, string[]> = {};
  const tab = one("tab");
  if (tab === "low") f.level = ["low"];
  else if (tab === "archived" || (tab === undefined && one("archives") === "1")) f.level = ["archived"];
  const type = one("type");
  if (isKind(type)) f.kind = [type];
  const { defaults, defaultSort } = stockView;
  return writeView(stockView, { view: defaults.view, q: one("q") ?? "", f, sort: defaultSort, group: defaults.group });
}

// What the stock forms send, checked before the database sees it, and its refusals in words.

import { type T, fr, frT } from "@/lib/admin/i18n/core";
import { parseMAD } from "@/lib/money";
import { KIND_UNIT, type MaterialKind, type Unit, isKind, isUnit, parseQty } from "./bom";

/** the variants a design asks for, by kind: picked from a list so they always match */
export const VARIANTS: Partial<Record<MaterialKind, { v: string; label: string }[]>> = {
  glass: [{ v: "clear", label: fr("Clair") }, { v: "bronze", label: fr("Bronze") }, { v: "smoked", label: fr("Fumé") }],
  frame: [{ v: "brass", label: fr("Laiton") }, { v: "oak", label: fr("Chêne") }, { v: "walnut", label: fr("Noyer") }, { v: "black", label: fr("Noir") }],
  mount: [{ v: "wall", label: fr("Murale") }, { v: "floor", label: fr("Sur pied") }],
};
export const variantLabel = (kind: string, v: string | null, t: T = frT) => {
  const label = v ? VARIANTS[kind as MaterialKind]?.find((x) => x.v === v)?.label : undefined;
  return label ? t(label) : v;
};

export type MaterialP = {
  name: string; kind: MaterialKind; variant: string; unit: Unit; cost_c: number; supplier_id: string;
  min_qty: number; on_hand?: number; note: string; active: boolean;
};
export type MaterialErrors = Partial<Record<"name" | "kind" | "variant" | "unit" | "cost" | "min" | "on_hand" | "note", string>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMaterial(get: (k: string) => FormDataEntryValue | null, isNew: boolean): { p: MaterialP } | { errors: MaterialErrors } {
  const s = (k: string) => String(get(k) ?? "").trim();
  const errors: MaterialErrors = {};
  const name = s("name");
  if (!name) errors.name = fr("Donnez un nom, par exemple « Verre clair 4 mm ».");
  else if (name.length > 120) errors.name = fr("120 caractères au plus.");
  const kind = s("kind");
  if (!isKind(kind)) errors.kind = fr("Choisissez le type.");
  const variant = s("variant");
  const list = isKind(kind) ? VARIANTS[kind] : undefined;
  if (list && variant && !list.some((x) => x.v === variant)) errors.variant = fr("Choisissez dans la liste.");
  const unit = s("unit") || (isKind(kind) ? KIND_UNIT[kind] : "");
  if (!isUnit(unit)) errors.unit = fr("Choisissez l'unité.");
  const costS = s("cost");
  const cost = costS ? parseMAD(costS) : 0;
  if (cost === null) errors.cost = fr("Écrivez un prix, par exemple 180 ou 180,50.");
  const minS = s("min");
  const min = minS ? parseQty(minS) : 0;
  if (min === null) errors.min = fr("Écrivez un nombre, par exemple 5 ou 2,5.");
  let on_hand: number | undefined;
  if (isNew) {
    const h = s("on_hand");
    const q = h ? parseQty(h) : 0;
    if (q === null) errors.on_hand = fr("Écrivez ce qu'il y a en stock, par exemple 12 ou 3,5.");
    else on_hand = q;
  }
  const note = s("note");
  if (note.length > 500) errors.note = fr("500 caractères au plus.");
  const supplier = s("supplier");
  if (Object.keys(errors).length) return { errors };
  return {
    p: {
      name, kind: kind as MaterialKind, variant: list ? variant : "", unit: unit as Unit, cost_c: cost!, min_qty: min!,
      supplier_id: UUID.test(supplier) ? supplier : "", note, active: isNew || get("active") === "on", ...(isNew ? { on_hand } : {}),
    },
  };
}

export const MOVE_KINDS = ["receive", "adjust", "count"] as const;
export type MoveKind = (typeof MOVE_KINDS)[number];
export const MOVE_LABEL: Record<string, string> = {
  receive: fr("Réception"), adjust: fr("Correction"), count: fr("Inventaire"), use: fr("Utilisé"), unuse: fr("Remis en stock"),
};

export function stockRefusal(e: { message?: string } | null | undefined): string {
  switch (e?.message) {
    case "stale": return fr("Quelqu'un vient de modifier cette fiche. Rechargez la page, puis refaites votre changement.");
    case "manager_only": return fr("Seul le gérant peut faire cela.");
    case "material_taken": return fr("Un autre matériau actif a déjà ce type et cette variante : un miroir ne saurait pas lequel prendre.");
    case "unit_fixed": return fr("Le type et l'unité ne changent plus une fois du stock enregistré. Créez un nouveau matériau.");
    case "bad_material": return fr("Une valeur n'est pas valable. Vérifiez les champs.");
    case "bad_qty": return fr("La quantité n'est pas valable.");
    case "reason_needed": return fr("Écrivez la raison : elle reste dans l'historique.");
    case "order_closed": return fr("Cette commande est livrée ou annulée : ses matériaux ne changent plus.");
    case "already_used": return fr("Ce matériau est déjà découpé : il ne se retire plus.");
    case "name_needed": return fr("Donnez un nom.");
    case "bad_supplier": return fr("Le délai doit être un nombre de jours.");
    case "not_found": return fr("Cette fiche n'existe plus. Rechargez la page.");
    default: return fr("Ça n'a pas marché. Réessayez dans un instant.");
  }
}

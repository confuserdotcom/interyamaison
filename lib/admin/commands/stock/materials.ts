import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { parseMAD } from "@/lib/money";
import { parseQty } from "@/lib/stock/bom";
import { MOVE_KINDS, type MoveKind, parseMaterial, stockRefusal } from "@/lib/stock/form";
import { purchaseRefusal } from "@/lib/stock/purchase";
import { type Ctx, command } from "../types";
import { refusedIn } from "./shared";

/* What is on the shelves (CON-331). Quantities and amounts are the text a person writes ("2,5"). */

export function refreshStock(ctx: Ctx) {
  ctx.refresh.path("/admin/stock", "layout");
  ctx.refresh.path("/admin");
}

export type MaterialInput = {
  id?: string; version?: number; name: string; kind: string; variant: string; unit: string; cost: string; min: string;
  onHand?: string; supplier: string; note: string; active: boolean;
};

/**
 * A material added (with what is on the shelf) or changed. A change writes every field, so every
 * field is required: one left out is `malformed`, never wiped. Rung "undo": the old values can be
 * saved again, and a material added by mistake is archived.
 */
export const saveMaterial = command<MaterialInput, { id: string; created: boolean }>({
  name: "stock.save_material",
  cap: "purchasing.write",
  rung: "undo",
  label: { fr: "Ajouter ou modifier un matériau", en: "Add or change a material" },
  input: z.object({
    id: z.uuid().optional(), version: z.number().int().nonnegative().optional(), name: z.string().max(500), kind: z.string().max(40),
    variant: z.string().max(40), unit: z.string().max(20), cost: z.string().max(40), min: z.string().max(40), onHand: z.string().max(40).optional(),
    supplier: z.string().max(40), note: z.string().max(5000), active: z.boolean(),
  }).refine((i) => !i.id || i.version !== undefined, { path: ["version"] }),
  async run(ctx, i) {
    const form: Record<string, string> = {
      name: i.name, kind: i.kind, variant: i.variant, unit: i.unit, cost: i.cost, min: i.min,
      on_hand: i.onHand ?? "", supplier: i.supplier, note: i.note, active: i.active ? "on" : "",
    };
    const r = parseMaterial((k) => form[k] ?? null, !i.id);
    if ("errors" in r) return { ok: false, invalid: fr("Vérifiez les champs en rouge."), fields: r.errors as Record<string, string> };
    const { data, error } = await ctx.sb.rpc("save_material", { p_id: (i.id ?? null) as string, p_version: i.version ?? 0, p: r.p as never });
    if (error || !data) return refusedIn(stockRefusal, error);
    refreshStock(ctx);
    return { ok: true, value: { id: data, created: !i.id } };
  },
});

/** stock received, corrected or counted for one material. Rung "undo": a correction puts it back */
export const moveStock = command<{ id: string; version: number; kind: MoveKind; qty: string; cost?: string; reason?: string }, { kind: MoveKind }>({
  name: "stock.move",
  cap: "stock.move",
  rung: "undo",
  label: { fr: "Recevoir, corriger ou compter un matériau", en: "Receive, correct or count a material" },
  input: z.object({
    id: z.uuid(), version: z.number().int().nonnegative(), kind: z.enum(MOVE_KINDS), qty: z.string().max(40),
    cost: z.string().max(40).optional(), reason: z.string().max(300).optional(),
  }),
  async run(ctx, { id, version, kind, qty, cost = "", reason = "" }) {
    const q = parseQty(qty, { signed: kind === "adjust" });
    if (q === null || (kind !== "count" && q === 0)) {
      return { ok: false, invalid: kind === "adjust" ? fr("Écrivez la différence, par exemple -2 pour deux de moins.") : fr("Écrivez une quantité, par exemple 10 ou 2,5.") };
    }
    let c: number | null = null;
    if (kind === "receive" && cost.trim()) {
      c = parseMAD(cost);
      if (c === null) return { ok: false, invalid: fr("Écrivez le prix à l'unité, par exemple 180 ou 180,50.") };
    }
    const why = reason.trim();
    if (kind !== "receive" && !why) return refusedIn(stockRefusal, { message: "reason_needed" });
    const { error } = await ctx.sb.rpc("move_stock", { p_material: id, p_version: version, p_kind: kind, p_qty: q, p_cost: c as number, p_reason: why || (null as unknown as string) });
    if (error) return refusedIn(stockRefusal, error);
    refreshStock(ctx);
    return { ok: true, value: { kind } };
  },
});

export type StockDiff = { material: string; name: string; unit: string; was: number; now: number; diff: number };

/**
 * A count session: what is on the shelf, with one reason. Lines left empty are skipped. Rung
 * "undo": the answer holds each old quantity (`was`), so counting those again puts it back.
 */
export const countStock = command<{ counts: { material: string; qty: string }[]; reason: string }, { diffs: StockDiff[]; counted: number }>({
  name: "stock.count",
  cap: "stock.move",
  rung: "undo",
  label: { fr: "Enregistrer un inventaire", en: "Record a stock count" },
  input: z.object({ counts: z.array(z.object({ material: z.uuid(), qty: z.string().max(40) })).max(500), reason: z.string().max(300) }),
  async run(ctx, { counts, reason }) {
    const list: { material: string; qty: number }[] = [];
    for (const c of counts) {
      if (!c.qty.trim()) continue;
      const q = parseQty(c.qty);
      if (q === null) return { ok: false, invalid: fr("Une quantité n'est pas un nombre : écrivez par exemple 12 ou 2,5.") };
      list.push({ material: c.material, qty: q });
    }
    if (!list.length) return refusedIn(purchaseRefusal, { message: "nothing_counted" });
    const why = reason.trim();
    if (!why) return refusedIn(purchaseRefusal, { message: "reason_needed" });
    const { data, error } = await ctx.sb.rpc("count_stock", { p_counts: list as never, p_reason: why });
    if (error) return refusedIn(purchaseRefusal, error);
    refreshStock(ctx);
    return { ok: true, value: { diffs: (data ?? []) as StockDiff[], counted: list.length } };
  },
});

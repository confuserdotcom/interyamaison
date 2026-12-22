import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { parseQty } from "@/lib/stock/bom";
import { type LineIn, PURCHASE_NUMBER, parseLines, purchaseRefusal } from "@/lib/stock/purchase";
import { refreshStock } from "../stock/materials";
import { refusedIn } from "../stock/shared";
import { type Ctx, command } from "../types";

/* Purchase orders to suppliers (CON-331). */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER = z.string().regex(PURCHASE_NUMBER);

function refresh(ctx: Ctx, number: string) {
  refreshStock(ctx);
  ctx.refresh.path(`/admin/stock/commandes/${number}`);
}

const byNumber = async (ctx: Ctx, number: string) =>
  (await ctx.sb.from("purchase_orders").select("id, version").eq("number", number).maybeSingle()).data;

export type PurchaseInput = { id?: string; version?: number; supplier: string; expected: string; note: string; lines: LineIn[] };

/**
 * A new purchase order, or a draft changed; every field is written, so every field is required.
 * A wrong line is named in `fields` as `lines.<index>`. Rung "undo": it stays a draft.
 */
export const savePurchase = command<PurchaseInput, { number: string; created: boolean }>({
  name: "purchases.save",
  cap: "purchasing.write",
  rung: "undo",
  label: { fr: "Préparer un bon de commande fournisseur", en: "Prepare a supplier purchase order" },
  input: z.object({
    id: z.uuid().optional(), version: z.number().int().nonnegative().optional(), supplier: z.string().max(40), expected: z.string().max(40),
    note: z.string().max(5000), lines: z.array(z.object({ material: z.string().max(40), qty: z.string().max(40), cost: z.string().max(40) })).max(200),
  }).refine((i) => !i.id || i.version !== undefined, { path: ["version"] }),
  async run(ctx, i) {
    const note = i.note.trim();
    if (!UUID.test(i.supplier)) return refusedIn(purchaseRefusal, { message: "supplier_needed" });
    if (i.expected && !DAY.test(i.expected)) return { ok: false, invalid: fr("La date n'est pas valable.") };
    if (note.length > 500) return { ok: false, invalid: fr("La note fait 500 caractères au plus.") };
    const r = parseLines(i.lines);
    if ("error" in r) return { ok: false, invalid: r.error, ...(r.row !== undefined && { fields: { [`lines.${r.row}`]: r.error } }) };
    const { data, error } = await ctx.sb.rpc("save_purchase", {
      p_id: (i.id ?? null) as string, p_version: i.version ?? 0,
      p: { supplier_id: i.supplier, expected_on: i.expected, note, lines: r.lines } as never,
    });
    if (error || !data) return refusedIn(purchaseRefusal, error);
    refresh(ctx, data);
    return { ok: true, value: { number: data, created: !i.id } };
  },
});

/**
 * The draft marked as gone to the supplier: it can no longer be changed, hence "tap". Nothing leaves
 * from here (the person sends the PDF themselves), so it does not carry `sends`.
 */
export const sendPurchase = command<{ number: string }, { number: string }>({
  name: "purchases.send",
  cap: "purchasing.write",
  rung: "tap",
  label: { fr: "Marquer un bon comme envoyé au fournisseur", en: "Mark a purchase order as sent to the supplier" },
  input: z.object({ number: NUMBER }),
  async run(ctx, { number }) {
    const p = await byNumber(ctx, number);
    if (!p) return refusedIn(purchaseRefusal, { message: "not_found" });
    const { error } = await ctx.sb.rpc("send_purchase", { p_id: p.id, p_version: p.version });
    if (error) return refusedIn(purchaseRefusal, error);
    refresh(ctx, number);
    return { ok: true, value: { number } };
  },
});

/** a cancelled order cannot be opened again, hence "tap" */
export const cancelPurchase = command<{ number: string }, { number: string }>({
  name: "purchases.cancel",
  cap: "purchasing.write",
  rung: "tap",
  label: { fr: "Annuler un bon de commande fournisseur", en: "Cancel a supplier purchase order" },
  input: z.object({ number: NUMBER }),
  async run(ctx, { number }) {
    const p = await byNumber(ctx, number);
    if (!p) return refusedIn(purchaseRefusal, { message: "not_found" });
    const { error } = await ctx.sb.rpc("cancel_purchase", { p_id: p.id, p_version: p.version });
    if (error) return refusedIn(purchaseRefusal, error);
    refresh(ctx, number);
    return { ok: true, value: { number } };
  },
});

/**
 * What arrived, line by line; empty and zero lines are skipped. It adds stock, sets each material's
 * cost and can close the order, and nothing takes a receipt back: "tap", not "undo".
 */
export const receivePurchase = command<{ number: string; lines: { line: string; qty: string }[] }, { number: string; status: "received" | "partial" }>({
  name: "purchases.receive",
  cap: "stock.move",
  rung: "tap",
  label: { fr: "Noter ce qui est arrivé d'un bon de commande", en: "Record what arrived from a purchase order" },
  input: z.object({ number: NUMBER, lines: z.array(z.object({ line: z.uuid(), qty: z.string().max(40) })).max(100) }),
  async run(ctx, { number, lines }) {
    const got: { line: string; qty: number }[] = [];
    for (const l of lines) {
      if (!l.qty.trim()) continue;
      const q = parseQty(l.qty);
      if (q === null) return { ok: false, invalid: fr("Écrivez une quantité, par exemple 10 ou 2,5.") };
      if (q > 0) got.push({ line: l.line, qty: q });
    }
    if (!got.length) return refusedIn(purchaseRefusal, { message: "nothing_received" });
    const p = await byNumber(ctx, number);
    if (!p) return refusedIn(purchaseRefusal, { message: "not_found" });
    const { data, error } = await ctx.sb.rpc("receive_purchase", { p_id: p.id, p_version: p.version, p_lines: got as never });
    if (error) return refusedIn(purchaseRefusal, error);
    refresh(ctx, number);
    return { ok: true, value: { number, status: data === "received" ? "received" : "partial" } };
  },
});

import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { parseQty } from "@/lib/stock/bom";
import { stockRefusal } from "@/lib/stock/form";
import { reserveOrder } from "@/lib/stock/reserve";
import { type Ctx, command } from "../types";
import { refreshStock } from "./materials";
import { refusedIn } from "./shared";

/* An order's materials: worked out from its designs, or added and removed by hand. Rung "undo". */

const ORDER = z.string().regex(/^C-\d{4}-\d{4,}$/);

const orderId = async (ctx: Ctx, number: string) => (await ctx.sb.from("orders").select("id").eq("number", number).maybeSingle()).data?.id;

function refresh(ctx: Ctx, number: string) {
  refreshStock(ctx);
  ctx.refresh.path(`/admin/orders/${number}`);
}

export type Missing = { kind: string; variant: string | null; qty: number };

/** worked out again from the designs; what was added by hand or already cut stays */
export const recalcOrder = command<{ number: string }, { missing: Missing[] }>({
  name: "stock.recalc_order",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Recalculer les matériaux d'une commande", en: "Work out an order's materials again" },
  input: z.object({ number: ORDER }),
  async run(ctx, { number }) {
    const id = await orderId(ctx, number);
    if (!id) return refusedIn(stockRefusal, { message: "not_found" });
    const r = await reserveOrder(ctx.sb, id);
    if (r.error) return refusedIn(stockRefusal, { message: r.error });
    refresh(ctx, number);
    return { ok: true, value: { missing: r.missing } };
  },
});

export const reserveByHand = command<{ number: string; material: string; qty: string }, { number: string }>({
  name: "stock.reserve",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Réserver un matériau pour une commande", en: "Reserve a material for an order" },
  input: z.object({ number: ORDER, material: z.uuid(), qty: z.string().max(40) }),
  async run(ctx, { number, material, qty }) {
    const q = parseQty(qty);
    if (!q) return { ok: false, invalid: fr("Écrivez une quantité, par exemple 2 ou 0,5.") };
    const id = await orderId(ctx, number);
    if (!id) return refusedIn(stockRefusal, { message: "not_found" });
    const { error } = await ctx.sb.rpc("reserve_by_hand", { p_order: id, p_material: material, p_qty: q });
    if (error) return refusedIn(stockRefusal, error);
    refresh(ctx, number);
    return { ok: true, value: { number } };
  },
});

export const dropReservation = command<{ number: string; id: string }, { number: string }>({
  name: "stock.release",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Retirer un matériau réservé d'une commande", en: "Remove a reserved material from an order" },
  input: z.object({ number: ORDER, id: z.uuid() }),
  async run(ctx, { number, id }) {
    const { error } = await ctx.sb.rpc("drop_reservation", { p_id: id });
    if (error) return refusedIn(stockRefusal, error);
    refresh(ctx, number);
    return { ok: true, value: { number } };
  },
});

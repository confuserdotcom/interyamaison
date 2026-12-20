import { fr } from "@/lib/admin/i18n/core";
import { parseMAD } from "@/lib/money";
import { refusedBy } from "../said";
import type { Ctx } from "../types";

export const ORDER_GONE = fr("Cette commande n'existe plus.");

export type LoadedOrder = { id: string; number: string; status: string; due_on: string | null; version: number; client_id: string; updated_by: string | null };

/** the order as RLS lets this person see it: an id alone is never trusted */
export async function loadOrder(ctx: Ctx, id: string): Promise<LoadedOrder | null> {
  const { data } = await ctx.sb.from("orders").select("id, number, status, due_on, version, client_id, updated_by").eq("id", id).maybeSingle();
  return data;
}

export function refreshOrder(ctx: Ctx, o: { number: string; client_id: string }) {
  ctx.refresh.path(`/admin/orders/${o.number}`);
  ctx.refresh.path("/admin/orders");
  ctx.refresh.path(`/admin/clients/${o.client_id}`);
  ctx.refresh.path("/admin");
}

/** someone else changed the order in between: a conflict naming them when it can tell */
export async function orderStale(ctx: Ctx, orderId: string) {
  const { data: o } = await ctx.sb.from("orders").select("updated_by").eq("id", orderId).maybeSingle();
  const { data: p } = o?.updated_by ? await ctx.sb.from("profiles").select("full_name").eq("id", o.updated_by).maybeSingle() : { data: null };
  if (p?.full_name) return { ok: false as const, conflict: fr("{who} vient de modifier cette commande. La page montre maintenant son choix : vérifiez, puis refaites votre changement."), vars: { who: p.full_name } };
  return { ok: false as const, conflict: fr("Quelqu'un vient de modifier cette fiche. Rechargez la page, puis refaites votre changement.") };
}

/** why the database refused a change to an order */
export async function orderRefused(ctx: Ctx, e: { message?: string; code?: string; details?: string } | null, orderId: string) {
  return e?.message === "stale" ? orderStale(ctx, orderId) : refusedBy(e);
}

/**
 * An amount as a person writes it ("1 200" or "1 200,50" dirhams), in centimes. The assistant sends
 * the same text the form does, so one parser decides what an amount is.
 */
export const amountOf = (s: string) => parseMAD(s.trim());

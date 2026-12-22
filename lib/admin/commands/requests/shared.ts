import { fr } from "@/lib/admin/i18n/core";
import type { Ctx } from "../types";

export const GONE = fr("Cette demande n'existe plus.");

/** every command re-reads the request through RLS: an id alone is never trusted */
export async function loadRequest(ctx: Ctx, id: string) {
  const { data } = await ctx.sb.from("requests").select("id, number, status, assigned_to, lang, clients(email, name, phone)").eq("id", id).maybeSingle();
  return data;
}

export function refreshRequest(ctx: Ctx, number: string) {
  ctx.refresh.path(`/admin/requests/${number}`);
  ctx.refresh.path("/admin/requests");
  ctx.refresh.path("/admin");
}

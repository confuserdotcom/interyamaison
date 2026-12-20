import { fr } from "@/lib/admin/i18n/core";
import { refusedBy } from "../said";
import type { Ctx } from "../types";

export const QUOTE_GONE = fr("Ce devis n'existe plus.");

type Loaded = NonNullable<Awaited<ReturnType<typeof loadQuote>>>;

/** the quote as RLS lets this person see it: an id alone is never trusted */
export async function loadQuote(ctx: Ctx, id: string) {
  const { data } = await ctx.sb.from("quotes").select("id, number, status, version, updated_by, request_id, client_id, requests(number)").eq("id", id).maybeSingle();
  return data;
}

export function refreshQuote(ctx: Ctx, q: Pick<Loaded, "number" | "client_id" | "requests">) {
  ctx.refresh.path(`/admin/quotes/${q.number}`);
  ctx.refresh.path("/admin/quotes");
  if (q.requests?.number) ctx.refresh.path(`/admin/requests/${q.requests.number}`);
  ctx.refresh.path(`/admin/clients/${q.client_id}`);
  ctx.refresh.path("/admin/requests");
  ctx.refresh.path("/admin");
}

/**
 * Why the database refused a change to a quote. Someone saving in between, or the quote having gone
 * out meanwhile, is a `conflict`, and it names who saved when it can tell.
 */
export async function quoteRefused(ctx: Ctx, e: { message?: string; code?: string; details?: string } | null, quoteId: string) {
  if (e?.message === "stale") {
    const { data: q } = await ctx.sb.from("quotes").select("updated_by").eq("id", quoteId).maybeSingle();
    const { data: p } = q?.updated_by ? await ctx.sb.from("profiles").select("full_name").eq("id", q.updated_by).maybeSingle() : { data: null };
    if (p?.full_name) return { ok: false as const, conflict: fr("{who} vient de modifier ce devis. Rechargez la page, puis refaites votre changement."), vars: { who: p.full_name } };
  }
  const r = refusedBy(e);
  if ((e?.message === "stale" || e?.message === "not_draft") && "invalid" in r) return { ok: false as const, conflict: r.invalid };
  return r;
}

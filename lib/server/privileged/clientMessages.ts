import "server-only";
import { supabaseService } from "@/lib/supabase/service";

/*
 * Who to write to when an order moves on or a visit is booked.
 *
 * The gate: sendStageUpdate() and sendVisitEmail() call these once the change itself was allowed
 * (requireCan in the admin, or the client's own link). The caller may lack the right to read the
 * client's contact details, or not be signed in, and the message still has to go. The details go
 * into that message only, never back to the caller's screen.
 */

/** the order's client and the token of their private link; null when there is no way to write to them */
export async function orderToTell(orderNumber: string) {
  const db = supabaseService();
  const { data: o } = await db.from("orders").select("id, number, quote_id, clients(name, email, phone, lang)").eq("number", orderNumber).maybeSingle();
  const client = o?.clients;
  if (!o?.quote_id || !client || (!client.email && !client.phone)) return null;
  const { data: l } = await db.rpc("link_of_quote", { p_quote: o.quote_id });
  const token = (l as { token?: string } | null)?.token;
  return token ? { id: o.id, number: o.number, token, client } : null;
}

/** a visit still planned, and its client */
export async function visitToConfirm(appointmentId: string) {
  const { data } = await supabaseService().from("appointments")
    .select("id, kind, status, starts_at, address, request_id, clients(name, email, lang)").eq("id", appointmentId).maybeSingle();
  return data?.status === "planned" ? data : null;
}

import "server-only";
import { reserveOrder } from "@/lib/stock/reserve";
import { supabaseService } from "@/lib/supabase/service";

/**
 * After a quote is accepted, by the team or on the client's link: reserve the new order's materials.
 *
 * The gate: accept_quote or client_accept has just made this order and given its number. A client
 * accepting on their link is not signed in, so this runs with the service-role client. Nothing is
 * returned to the caller.
 */
export async function reserveByNumber(number: string): Promise<void> {
  try {
    const sb = supabaseService();
    const { data } = await sb.from("orders").select("id").eq("number", number).maybeSingle();
    if (data) await reserveOrder(sb, data.id);
  } catch {
    // stock not set up or keys missing: the order stands, the team can recalculate from its page
  }
}

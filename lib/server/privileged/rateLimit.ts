import "server-only";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The counters that hold back a script (rate limits), shared by every server instance.
 *
 * The gate: every visitor is counted, signed in or not. The database functions are closed to the
 * public key, so a visitor can neither read nor fill somebody else's counter. Keys hold a hashed
 * address, never the address. When the check itself fails, the caller must refuse (CON-211).
 */

/** counts one try under `key`; false when the hour's `max` is used up. Throws when the check itself failed. */
export async function takeRate(key: string, max: number): Promise<boolean> {
  const { data, error } = await supabaseService().rpc("take_rate_limit", { p_key: key, p_max: max, p_window: "1 hour" });
  if (error) throw new Error(error.message);
  return data === true;
}

/**
 * The checkout's and the forms' limits; the error is "rate_limited" over the limit, anything else is a failed check.
 * `device` is the hashed browser key (CON-394). Until the live database has the two-argument functions
 * (migration 20261231000051), PostgREST answers PGRST202 "function not found": then we ask again
 * with the address only, so a deploy before the migration never refuses every order.
 */
export async function checkFormRate(
  fn: "order_rate" | "lead_rate", ipHash: string | undefined, device?: string,
): Promise<{ message?: string } | null> {
  const sb = supabaseService();
  const { error } = await sb.rpc(fn, { p_ip_hash: ipHash, p_device: device });
  if (error && device && (error as { code?: string }).code === "PGRST202") {
    console.warn(`[${fn}] no p_device argument on this database yet, counting by address only`);
    return (await sb.rpc(fn, { p_ip_hash: ipHash })).error;
  }
  return error;
}

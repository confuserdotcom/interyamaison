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

/** the checkout's and the forms' limits; the error is "rate_limited" over the limit, anything else is a failed check */
export async function checkFormRate(fn: "order_rate" | "lead_rate", ipHash: string | undefined): Promise<{ message?: string } | null> {
  const { error } = await supabaseService().rpc(fn, { p_ip_hash: ipHash });
  return error;
}

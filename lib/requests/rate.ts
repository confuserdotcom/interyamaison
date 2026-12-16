import { ipHash, clientIp } from "@/lib/requests/submit";
import { supabaseService } from "@/lib/supabase/service";

/**
 * The answer of a rate-limit function (order_rate, lead_rate): "limited" when the
 * caller went over, and also when the check itself failed. A database error or a
 * timeout must not open the door exactly when the site is under stress (CON-211).
 * Only a clean answer lets the request through.
 */
export function rateVerdict(error: { message?: string } | null): "allowed" | "limited" {
  return error ? "limited" : "allowed";
}

/**
 * True when this visitor must wait. With no database configured (local dev, the
 * static e2e job) nothing is stored, so there is nothing to protect: the form
 * still works. With a database, any failure of the check counts as limited and
 * is logged, so Sentry sees it.
 */
export async function overLimit(fn: "order_rate" | "lead_rate", forwarded: string | null): Promise<boolean> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !key) return false;
  const ip = clientIp(forwarded);
  let error: { message?: string } | null;
  try {
    ({ error } = await supabaseService().rpc(fn, { p_ip_hash: ip ? ipHash(ip, key) : undefined }));
  } catch (e) {
    error = { message: e instanceof Error ? e.message : String(e) };
  }
  if (error && error.message !== "rate_limited") console.error(`[${fn}] check failed, refusing:`, error.message);
  return rateVerdict(error) === "limited";
}

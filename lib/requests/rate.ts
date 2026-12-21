import { cookies } from "next/headers";
import { deviceKey } from "@/lib/requests/device";
import { ipHash, clientIp } from "@/lib/requests/submit";
import { checkFormRate } from "@/lib/server/privileged/rateLimit";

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
 * The browser's own key is counted first (CON-394), so phones sharing one mobile
 * address are not held back by each other.
 */
export async function overLimit(fn: "order_rate" | "lead_rate", forwarded: string | null): Promise<boolean> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !key) return false;
  const ip = clientIp(forwarded);
  let error: { message?: string } | null;
  try {
    const device = ipHash(deviceKey(await cookies()), key);
    error = await checkFormRate(fn, ip ? ipHash(ip, key) : undefined, device);
  } catch (e) {
    error = { message: e instanceof Error ? e.message : String(e) };
  }
  if (error && error.message !== "rate_limited") console.error(`[${fn}] check failed, refusing:`, error.message);
  return rateVerdict(error) === "limited";
}

/**
 * CON-402: the key submit_request counts its 5 requests an hour on. The browser's own key once the
 * database checks the address separately (request_rate); the address itself on a database that
 * can't yet, as before.
 */
export function requestLimitKey(gate: "ok" | "absent", addr: string | null, device: string): string | null {
  return gate === "ok" ? `dev:${device}` : addr;
}

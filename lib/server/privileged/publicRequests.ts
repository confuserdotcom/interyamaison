import "server-only";
import type { CleanRequest } from "@/lib/requests/parse";
import { supabaseService } from "@/lib/supabase/service";

/**
 * Stores a request sent from the public site.
 *
 * The gate: anyone may send a request, so the visitor is not signed in. parseRequest() has checked
 * every field and turned robots away before this; submit_request() checks again and holds back an
 * address that sends too many (the error is then "rate_limited"). Only the new request's id,
 * number and spam flag come back.
 */
export async function submitPublicRequest(row: Omit<CleanRequest, "files">, ipHash: string | null) {
  return await supabaseService().rpc("submit_request", { p: { ...row, ip_hash: ipHash } }).abortSignal(AbortSignal.timeout(8000));
}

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

/**
 * CON-402: the per-address (30 an hour) and site-wide limits for quote requests, before submit_request.
 * "absent": this database has no request_rate yet (PostgREST PGRST202), so the caller keeps the old
 * per-address limit. "failed": the check itself failed, and the caller must refuse (CON-211).
 */
export async function checkRequestRate(addr: string | null): Promise<"ok" | "limited" | "absent" | "failed"> {
  try {
    const { error } = await supabaseService().rpc("request_rate", { p_ip_hash: addr ?? undefined }).abortSignal(AbortSignal.timeout(8000));
    if (!error) return "ok";
    if (error.message === "rate_limited") return "limited";
    if ((error as { code?: string }).code === "PGRST202") return "absent";
    console.error("[request_rate] check failed, refusing:", error.message);
    return "failed";
  } catch (e) {
    console.error("[request_rate] check failed, refusing:", e instanceof Error ? e.message : e);
    return "failed";
  }
}

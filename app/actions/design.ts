"use server";
import { headers } from "next/headers";
import { parseDocument } from "@/lib/design/parseDocument";
import { TOKEN_RE } from "@/lib/design/share";
import { clientIp, ipHash } from "@/lib/requests/submit";
import { supabasePublic } from "@/lib/supabase/public";

export type SaveResult = { ok: true; token: string } | { ok: false; error: "invalid" | "rate" | "off" | "failed" };
/** "gone": no design behind that token any more; the studio then makes a new link */
export type UpdateResult = { ok: true; token: string } | { ok: false; error: "invalid" | "rate" | "off" | "failed" | "gone" };

/** the visitor's address as a keyed hash, for the rate limit only; never stored as is */
async function visitorHash(): Promise<string | undefined> {
  const ip = clientIp((await headers()).get("x-forwarded-for"));
  // the hash key is a server secret, as for requests; without one, only the site-wide limit applies
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return ip && secret ? ipHash(ip, secret) : undefined;
}

/**
 * "Save my design" in the studio (CON-19, ADR 0001). Public on purpose: anyone may save a
 * design. The document is checked here with the same limits as a studio link, then
 * save_design checks its shape and size again, rate-limits per visitor and site-wide, and
 * returns the token that is the private link. The visitor's address is only used as a keyed
 * hash for the rate limit, never stored.
 */
export async function saveDesign(input: unknown): Promise<SaveResult> {
  const doc = parseDocument(input);
  if (!doc) return { ok: false, error: "invalid" };
  const sb = supabasePublic();
  if (!sb) return { ok: false, error: "off" };
  const { data, error } = await sb
    .rpc("save_design", { p_doc: doc as never, p_ip_hash: await visitorHash() })
    .abortSignal(AbortSignal.timeout(8000));
  if (error || typeof data !== "string" || !TOKEN_RE.test(data)) {
    if (error?.message === "rate_limited") return { ok: false, error: "rate" };
    console.error("[design] save failed", error?.code, error?.message);
    return { ok: false, error: "failed" };
  }
  return { ok: true, token: data };
}

/**
 * "Save again" on a link this browser made (CON-60): saves over the design behind the token, so
 * the link the client already sent keeps working and shows the new design. The token is the
 * only key, as for opening: whoever holds the link may save over it (ADR 0001). The studio
 * offers it only for links this browser saved (lib/design/mine.ts). Same checks and rate limit
 * as a first save.
 */
export async function updateDesign(token: unknown, input: unknown): Promise<UpdateResult> {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return { ok: false, error: "invalid" };
  const doc = parseDocument(input);
  if (!doc) return { ok: false, error: "invalid" };
  const sb = supabasePublic();
  if (!sb) return { ok: false, error: "off" };
  const { data, error } = await sb
    .rpc("update_design", { p_token: token, p_doc: doc as never, p_ip_hash: await visitorHash() })
    .abortSignal(AbortSignal.timeout(8000));
  if (error || typeof data !== "boolean") {
    if (error?.message === "rate_limited") return { ok: false, error: "rate" };
    console.error("[design] update failed", error?.code, error?.message);
    return { ok: false, error: "failed" };
  }
  return data ? { ok: true, token } : { ok: false, error: "gone" };
}

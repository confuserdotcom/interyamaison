import { ipHash } from "@/lib/requests/submit";
import { supabaseService } from "@/lib/supabase/service";

/**
 * A fixed-window count kept in this server's memory. Cheap, but each Vercel
 * instance has its own and a cold start empties it, so it is only a first
 * filter: the shared limit is `allowShared` below (CON-205).
 */
const hits = new Map<string, { n: number; at: number }>();
export function allow(key: string, max: number, windowMs = 60 * 60_000) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.at > windowMs) {
    hits.set(key, { n: 1, at: now });
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at > windowMs) hits.delete(k);
    return true;
  }
  h.n++;
  return h.n <= max;
}

export const clientIp = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "anon";

/**
 * The AI routes' limit, shared by every server instance: counted in the
 * database (`take_rate_limit`, the same table as the checkout limit), per
 * visitor and for the whole site, so neither a script nor a crowd of made-up
 * addresses can run up the AI bill. The address is hashed before it leaves.
 * A failed check refuses: every call costs money with the AI provider.
 * With no database configured (local dev) only the memory count applies.
 */
export async function allowShared(kind: "assistant" | "vision", h: Headers, perVisitor: number, siteWide: number): Promise<boolean> {
  const ip = clientIp(h);
  if (!allow(`${kind}:${ip}`, perVisitor)) return false;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !secret) return true;
  try {
    const sb = supabaseService();
    const take = (key: string, max: number) => sb.rpc("take_rate_limit", { p_key: key, p_max: max, p_window: "1 hour" });
    const mine = await take(`ai:${kind}:${ipHash(ip, secret)}`, perVisitor);
    if (mine.error) throw new Error(mine.error.message);
    if (!mine.data) return false;
    const all = await take(`ai:${kind}:all`, siteWide);
    if (all.error) throw new Error(all.error.message);
    return all.data === true;
  } catch (e) {
    console.error(`[${kind}] rate check failed, refusing:`, e instanceof Error ? e.message : e);
    return false;
  }
}

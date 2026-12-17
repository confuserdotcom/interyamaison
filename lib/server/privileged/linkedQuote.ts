import "server-only";
import { quoteFile } from "@/app/admin/(app)/quotes/pdf";
import { supabasePublic } from "@/lib/supabase/public";
import { supabaseService } from "@/lib/supabase/service";

/**
 * The PDF of the quote a client's private link shows.
 *
 * The gate: the token in the link is the key (64 hex characters). client_view, asked with the
 * public key, says whether the link is open and which quote it may see; the service-role client
 * reads that one quote and nothing else. Null for a wrong, expired or closed link.
 */
export async function quotePdfForLink(token: string): Promise<{ name: string; data: Buffer } | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const sb = supabasePublic();
  if (!sb) return null;
  const { data } = await sb.rpc("client_view", { p_token: token });
  const view = data as { state?: string; quote?: { id?: string } } | null;
  const id = view?.state === "open" ? view.quote?.id : null;
  return id ? quoteFile(supabaseService() as never, { id }) : null;
}

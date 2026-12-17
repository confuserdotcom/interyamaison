import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

/**
 * Bypasses row-level security: whatever it is asked, it reads and writes. Used where no signed-in
 * user can be asked (the public checkout and order page, payment callbacks, the cron, WhatsApp)
 * and for what the team cannot do with their own client (invites, private files, the service log).
 * Lint allows it only in lib/server/privileged/ (CON-212, CON-223): each need is a named function
 * there, with its gate written next to it.
 */
export function supabaseService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service key is not configured");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

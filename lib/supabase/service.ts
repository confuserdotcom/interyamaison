import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

/**
 * Bypasses row-level security: whatever it is asked, it reads and writes. Used where no signed-in
 * user can be asked (the public checkout and order page, payment callbacks, the cron, WhatsApp)
 * and for admin-API calls (invites, bans) after requireCan. Each caller is its own gate.
 * Lint (CON-212) allows it only in lib/server/privileged/ and the files in its allowlist;
 * new needs become a named function there.
 */
export function supabaseService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service key is not configured");
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { supabaseEnv } from "@/lib/env";

/** A visitor's view, without cookies, so its results can be cached and shared. */
export function supabasePublic() {
  const env = supabaseEnv();
  return env ? createClient<Database>(env.url, env.anon, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

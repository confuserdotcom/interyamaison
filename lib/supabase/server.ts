import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/db/types";
import { supabaseEnv } from "@/lib/env";

/** Acts as the logged-in person: row-level security applies. */
export async function supabaseServer() {
  const env = supabaseEnv();
  if (!env) throw new Error("Supabase is not configured");
  const store = await cookies();
  return createServerClient<Database>(env.url, env.anon, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* a Server Component can't set cookies; proxy.ts refreshes the session */ }
      },
    },
  });
}

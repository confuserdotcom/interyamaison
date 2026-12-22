import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/db/types";
import { supabaseEnv } from "@/lib/env";
import { VIA_HEADER, type Via } from "@/lib/admin/history";

/**
 * Acts as the logged-in person: row-level security applies. `via` is what the history writes next to
 * each change when it is not made on a screen (CON-332). A label only: it opens and closes nothing.
 */
export async function supabaseServer(via: Via = "screen") {
  const env = supabaseEnv();
  if (!env) throw new Error("Supabase is not configured");
  const store = await cookies();
  return createServerClient<Database>(env.url, env.anon, {
    ...(via === "screen" ? {} : { global: { headers: { [VIA_HEADER]: via } } }),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); }
        catch { /* a Server Component can't set cookies; proxy.ts refreshes the session */ }
      },
    },
  });
}

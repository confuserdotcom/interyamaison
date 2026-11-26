import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import type { Hit, Kind } from "./kinds";

const KINDS = new Set<Kind>(["client", "request", "quote", "order", "material", "supplier"]);

/** runs admin_search as the signed-in person (row-level security applies); errors become an empty, flagged result */
export async function searchAll(q: string, lim = 20): Promise<{ hits: Hit[]; failed: boolean }> {
  const query = q.trim().slice(0, 100);
  if (query.length < 2) return { hits: [], failed: false };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_search", { q: query, lim });
  if (error) return { hits: [], failed: true };
  return { hits: (data ?? []).filter((h) => KINDS.has(h.kind as Kind)) as Hit[], failed: false };
}

import "server-only";
import type { Ctx } from "@/lib/admin/commands/types";
import { supabaseServer } from "@/lib/supabase/server";
import type { Role } from "@/lib/admin/permissions/matrix";
import { type Hit, type Kind, kindsFor } from "./kinds";

/** runs admin_search as the signed-in person (row-level security applies), keeps only the kinds the role may find; errors become an empty, flagged result. `own` is the person's client when the caller already has one. */
export async function searchAll(role: Role, q: string, lim = 20, own?: Ctx["sb"]): Promise<{ hits: Hit[]; failed: boolean }> {
  const query = q.trim().slice(0, 100);
  if (query.length < 2) return { hits: [], failed: false };
  const kinds = kindsFor(role);
  const sb = own ?? await supabaseServer();
  const { data, error } = await sb.rpc("admin_search", { q: query, lim });
  if (error) return { hits: [], failed: true };
  return { hits: (data ?? []).filter((h) => kinds.has(h.kind as Kind)) as Hit[], failed: false };
}

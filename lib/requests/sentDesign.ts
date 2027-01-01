import "server-only";
import { type DesignDocument } from "@/lib/design/document";
import { parseDocument } from "@/lib/design/parseDocument";
import type { supabaseServer } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** the design exactly as it was when the request was sent (CON-21); null for a request without one */
export async function sentDesign(sb: Sb, r: { design_id: string | null; design_version: number | null }): Promise<DesignDocument | null> {
  if (!r.design_id || !r.design_version) return null;
  const { data } = await sb.from("design_versions").select("document").eq("design_id", r.design_id).eq("version", r.design_version).maybeSingle();
  return data ? parseDocument(data.document) : null;
}

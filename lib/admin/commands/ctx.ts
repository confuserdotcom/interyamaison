import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { getAssurance, getStaff } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import type { Via } from "@/lib/admin/history";
import type { Ctx } from "./types";

/**
 * The context of the person calling, from their session: who they are, their second-step level and
 * their own Supabase client. A signed-out caller gets `staff: null`, which `execute` refuses as "login".
 * The assistant's route passes `via`, so the history shows what it did for the person (CON-332).
 */
export async function commandCtx(via: Via = "screen"): Promise<Ctx> {
  const [staff, sb] = await Promise.all([getStaff(), supabaseServer(via)]);
  const aal = staff ? await getAssurance() : { current: null, next: null };
  return {
    staff: staff && { id: staff.id, role: staff.role },
    aal,
    sb,
    refresh: { tag: (name) => updateTag(name), path: (path, type) => revalidatePath(path, type) },
    after: (work) => after(async () => { await work(); }),
  };
}

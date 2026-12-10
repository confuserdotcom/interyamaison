"use server";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { type NavPrefs, parsePrefs } from "./prefs";

/**
 * Saves a person's own sidebar (CON-91, ADR 0007). Row-level security keeps each row to its
 * owner; parsePrefs keeps what is stored to known-shaped keys. The sidebar already shows the
 * change before this returns, so there is no page refresh: the next load reads the row.
 */
export async function savePrefs(nav: NavPrefs): Promise<{ ok: boolean }> {
  await requireCan("team");
  const clean = parsePrefs(nav);
  const sb = await supabaseServer();
  const { error } = await sb.from("admin_prefs").upsert({ nav: clean });
  return { ok: !error };
}

/** back to the role's default sidebar: the row goes, so a later change to the defaults reaches this person */
export async function resetPrefs(): Promise<{ ok: boolean }> {
  const me = await requireCan("team");
  const sb = await supabaseServer();
  const { error } = await sb.from("admin_prefs").delete().eq("user_id", me.id);
  return { ok: !error };
}

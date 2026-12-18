"use server";
import { cookies } from "next/headers";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { parseOnboarding, withOnboarding } from "./guide";
import { LANG_COOKIE, parseLang } from "./lang";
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

/**
 * Back to the role's default sidebar. The sidebar part is emptied rather than the row deleted,
 * so the language (CON-97) stays; an empty `nav` still lets a later change to the defaults reach
 * this person.
 */
export async function resetPrefs(): Promise<{ ok: boolean }> {
  const me = await requireCan("team");
  const sb = await supabaseServer();
  const { error } = await sb.from("admin_prefs").update({ nav: {} }).eq("user_id", me.id);
  return { ok: !error };
}

/**
 * The admin language (CON-97): saved on the person's row so it follows them, and in this device's
 * cookie so the next first byte already has the right `<html lang>`. The caller refreshes the page.
 */
export async function saveLang(lang: unknown): Promise<{ ok: boolean }> {
  await requireCan("team");
  const l = parseLang(lang);
  if (!l) return { ok: false };
  const sb = await supabaseServer();
  const { error } = await sb.from("admin_prefs").upsert({ lang: l });
  // the cookie is this device's copy: set even if the row failed, so the choice holds here
  (await cookies()).set(LANG_COOKIE, l, { path: "/admin", maxAge: 31536000, sameSite: "lax" });
  return { ok: !error };
}

/**
 * Hides the set-up guide on Aujourd'hui, or brings it back (CON-310). Saved on the person's own row,
 * merged with what else they chose there. Before the `onboarding` column reaches a database, the
 * save fails and says so; the guide then simply stays.
 */
export async function saveGuideHidden(hidden: boolean): Promise<{ ok: boolean }> {
  return changeOnboarding({ guideHidden: hidden === true });
}

/** marks a tour or a tip as seen (CON-310 step 3), so it does not come back on any device */
export async function markSeen(mark: string): Promise<{ ok: boolean }> {
  return changeOnboarding({ seen: String(mark) });
}

async function changeOnboarding(change: { guideHidden?: boolean; seen?: string }): Promise<{ ok: boolean }> {
  const me = await requireCan("team");
  const sb = await supabaseServer();
  const { data } = await sb.from("admin_prefs").select("*").eq("user_id", me.id).maybeSingle();
  const onboarding = withOnboarding(parseOnboarding((data as { onboarding?: unknown } | null)?.onboarding), change);
  const { error } = await sb.from("admin_prefs").upsert({ onboarding });
  return { ok: !error };
}

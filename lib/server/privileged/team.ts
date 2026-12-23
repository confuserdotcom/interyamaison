import "server-only";
import type { Role } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The team's logins. Supabase keeps them outside the tables, behind its admin API, which only
 * answers the service-role key.
 *
 * The gate: every function here asks requireCan("users.manage") itself, so a caller that forgot
 * still gets nothing. Roles and the active flag are changed with the person's own client instead.
 */

const gate = () => requireCan("users.manage");

/** makes a login with no password yet, and the token of its one-time invitation. Throws when the address already has a login. */
export async function createInvite(email: string, name: string): Promise<{ userId: string; token: string }> {
  await gate();
  const { data, error } = await supabaseService().auth.admin.generateLink({ type: "invite", email, options: { data: { full_name: name } } });
  if (error || !data.user) throw error ?? new Error("no user");
  return { userId: data.user.id, token: data.properties.hashed_token };
}

/**
 * The profile that gives a new login its role. False when it failed; a new login is then removed,
 * never left without a profile. Someone invited before who never opened their link (it lasts 24 h)
 * already has a profile: it takes the new name and role, and their login is never removed (CON-324).
 */
export async function createProfile(userId: string, name: string, role: Role): Promise<boolean> {
  await gate();
  const db = supabaseService();
  const { data: had, error: unread } = await db.from("profiles").select("id").eq("id", userId).maybeSingle();
  if (unread) return false;
  if (had) return !(await db.from("profiles").update({ full_name: name, role }).eq("id", userId)).error;
  const { error } = await db.from("profiles").insert({ id: userId, full_name: name, role });
  if (error) await db.auth.admin.deleteUser(userId);
  return !error;
}

/** second wall behind the profile's active flag: blocks the login itself, or gives it back */
export async function setLoginBlocked(userId: string, blocked: boolean): Promise<void> {
  await gate();
  const { error } = await supabaseService().auth.admin.updateUserById(userId, { ban_duration: blocked ? "876000h" : "none" });
  if (error) console.error("[setLoginBlocked]", error.message);
}

/** e-mail of each login, and whether it was ever used, by user id */
export async function teamLogins(): Promise<Map<string, { email: string; used: boolean }>> {
  await gate();
  const { data } = await supabaseService().auth.admin.listUsers({ perPage: 1000 });
  return new Map(data.users.map((u) => [u.id, { email: u.email ?? "", used: !!u.last_sign_in_at }]));
}

/** whether each of these logins has a 6-digit code set up (a verified authenticator), by user id */
export async function codesSetUp(userIds: string[]): Promise<Map<string, boolean>> {
  await gate();
  const auth = supabaseService().auth.admin.mfa;
  // the login list does not carry the factors, so each person is asked; a page holds 50 at most
  const rows = await Promise.all(userIds.map(async (userId) => {
    const { data, error } = await auth.listFactors({ userId });
    return [userId, !error && (data?.factors ?? []).some((f) => f.status === "verified")] as const;
  }));
  return new Map(rows);
}

/**
 * Removes every authenticator of this login (CON-312): at the next sign-in the admin asks for a new
 * one (/admin/mfa/setup). Written to the history (`activity`) as who removed which factors, since
 * nothing in the tables changes by itself. The password and any open session are left as they are:
 * cutting access is a separate step. Returns how many were removed, or null when it failed.
 */
export async function resetCode(userId: string): Promise<number | null> {
  const me = await gate();
  const db = supabaseService();
  const { data, error } = await db.auth.admin.mfa.listFactors({ userId });
  if (error) return null;
  const factors = data?.factors ?? [];
  for (const f of factors) {
    const { error: e } = await db.auth.admin.mfa.deleteFactor({ userId, id: f.id });
    if (e) return null;
  }
  await db.from("activity").insert({
    actor: me.id, table_name: "auth.mfa_factors", row_id: userId, action: "delete",
    before: { factors: factors.map((f) => ({ id: f.id, type: f.factor_type, status: f.status, created_at: f.created_at })) },
    after: null,
  });
  return factors.length;
}


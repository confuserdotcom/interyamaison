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

/** the profile that gives a new login its role. False when it failed; the login is then removed, never left without a profile. */
export async function createProfile(userId: string, name: string, role: Role): Promise<boolean> {
  await gate();
  const db = supabaseService();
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

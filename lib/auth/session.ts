import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseEnv } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";
import { type Role, gate } from "./access";

export type Staff = { id: string; email: string; name: string; role: Role };

type Who = { staff: Staff | null; signedIn: boolean };

/** who is calling, verified with Supabase Auth (getUser, never the raw cookie); once per request */
const whoAmI = cache(async (): Promise<Who> => {
  if (!supabaseEnv()) return { staff: null, signedIn: false };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { staff: null, signedIn: false };
  const { data: p } = await sb.from("profiles").select("full_name, role, active").eq("id", user.id).maybeSingle();
  if (!p?.active) return { staff: null, signedIn: true };
  return { staff: { id: user.id, email: user.email ?? "", name: p.full_name, role: p.role }, signedIn: true };
});

/** the logged-in, active team member, or null */
export const getStaff = async (): Promise<Staff | null> => (await whoAmI()).staff;

const TO = { login: "/admin/login", denied: "/admin?refuse=1", mfa: "/admin/mfa", "mfa-setup": "/admin/mfa/setup" } as const;

/** a session whose profile is missing or switched off goes to login with a clear message */
async function toLogin(): Promise<never> {
  redirect((await whoAmI()).signedIn ? "/admin/login?acces=coupe" : TO.login);
}

export async function requireStaff(): Promise<Staff> {
  const s = await getStaff();
  if (gate(s, "staff") !== "ok") return toLogin();
  return s!;
}

export async function requireManager(): Promise<Staff> {
  const s = await getStaff();
  if (!s) return toLogin();
  const sb = await supabaseServer();
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  const g = gate(s, "manager", { current: data?.currentLevel ?? null, next: data?.nextLevel ?? null });
  if (g === "login") return toLogin();
  if (g !== "ok") redirect(TO[g]);
  return s;
}

/** anyone on the team, with the manager's two-step login done: the bar for requests and clients */
export async function requireTeam(): Promise<Staff> {
  const s = await requireStaff();
  return s.role === "manager" ? requireManager() : s;
}

export type FormState = { error?: string; ok?: string };

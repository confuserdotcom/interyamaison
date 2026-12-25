import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseEnv } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";
import { type Cap, type Gate, type Role, gate } from "./access";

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

/** the second-step level, once per request; the commands layer reads it to answer instead of redirect */
export const getAssurance = cache(async () => {
  const sb = await supabaseServer();
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return { current: data?.currentLevel ?? null, next: data?.nextLevel ?? null };
});

/** the logged-in, active team member, or null */
export const getStaff = async (): Promise<Staff | null> => (await whoAmI()).staff;

const TO = { login: "/admin/login", denied: "/admin?refuse=1", mfa: "/admin/mfa", "mfa-setup": "/admin/mfa/setup" } as const;

/** a session whose profile is missing or switched off goes to login with a clear message */
async function toLogin(): Promise<never> {
  redirect((await whoAmI()).signedIn ? "/admin/login?acces=coupe" : TO.login);
}

/** signed in and active, second step not asked: only for the password and two-step pages themselves */
export async function requireSignedIn(): Promise<Staff> {
  const s = await getStaff();
  if (!s) return toLogin();
  return s;
}

/**
 * For choosing a password: Supabase refuses the change on an account with a 6-digit code until that
 * code is entered, so it is asked first and the person comes back here (CON-459).
 */
export async function requirePasswordChange(): Promise<Staff> {
  const s = await requireSignedIn();
  const { current, next } = await getAssurance();
  if (next === "aal2" && current !== "aal2") redirect("/admin/mfa?next=/admin/password");
  return s;
}

/**
 * The one gate (D5): the caller holds at least one of these capabilities, with the second step done
 * when the role or the capability asks for it. Refused callers go home with a note, never to a 404.
 */
export async function requireCan(...caps: [Cap, ...Cap[]]): Promise<Staff> {
  const s = await getStaff();
  if (!s) return toLogin();
  const aal = await getAssurance();
  let worst: Gate = "denied";
  for (const cap of caps) {
    const g = gate(s, cap, aal);
    if (g === "ok") return s;
    if (g !== "denied") worst = g;
  }
  redirect(TO[worst as Exclude<Gate, "ok" | "login">]);
}

export type FormState = { error?: string; ok?: string };

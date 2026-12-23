"use server";
import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/session";
import { supabaseEnv } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";

export type SignInState = FormState & { email?: string };

/** `email` goes back with a refusal, so only the password is typed again */
export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const t = await adminT();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: t("Entrez votre e-mail et votre mot de passe."), email };
  if (!supabaseEnv()) return { error: t("L'admin n'est pas encore branché sur ce site."), email };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) return { error: t("Trop d'essais. Réessayez dans quelques minutes."), email };
    if (error.code === "user_banned") return { error: t("Votre accès a été coupé. Parlez-en au gérant."), email };
    return { error: t("E-mail ou mot de passe incorrect."), email };
  }
  const { data: p } = await sb.from("profiles").select("active").eq("id", data.user.id).maybeSingle();
  if (!p?.active) {
    await sb.auth.signOut();
    return { error: t("Votre accès a été coupé. Parlez-en au gérant."), email };
  }
  redirect("/admin");
}

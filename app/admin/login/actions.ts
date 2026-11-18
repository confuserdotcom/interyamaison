"use server";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/session";
import { supabaseEnv } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Entrez votre e-mail et votre mot de passe." };
  if (!supabaseEnv()) return { error: "L'admin n'est pas encore branché sur ce site." };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) return { error: "Trop d'essais. Réessayez dans quelques minutes." };
    if (error.code === "user_banned") return { error: "Votre accès a été coupé. Parlez-en au gérant." };
    return { error: "E-mail ou mot de passe incorrect." };
  }
  const { data: p } = await sb.from("profiles").select("active").eq("id", data.user.id).maybeSingle();
  if (!p?.active) {
    await sb.auth.signOut();
    return { error: "Votre accès a été coupé. Parlez-en au gérant." };
  }
  redirect("/admin");
}

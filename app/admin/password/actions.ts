"use server";
import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { requirePasswordChange, type FormState } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  await requirePasswordChange();
  const t = await adminT();
  const a = String(form.get("password") ?? ""), b = String(form.get("again") ?? "");
  if (a.length < 12) return { error: t("Au moins 12 caractères.") };
  if (a !== b) return { error: t("Les deux mots de passe ne sont pas identiques.") };
  const { error } = await (await supabaseServer()).auth.updateUser({ password: a });
  if (error?.code === "same_password") return { error: t("C'est déjà votre mot de passe. Choisissez-en un autre.") };
  if (error) return { error: t("Ce mot de passe n'a pas été accepté. Essayez-en un autre.") };
  redirect("/admin");
}

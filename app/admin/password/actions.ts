"use server";
import { redirect } from "next/navigation";
import { requireSignedIn, type FormState } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  await requireSignedIn();
  const a = String(form.get("password") ?? ""), b = String(form.get("again") ?? "");
  if (a.length < 12) return { error: "Au moins 12 caractères." };
  if (a !== b) return { error: "Les deux mots de passe ne sont pas identiques." };
  const { error } = await (await supabaseServer()).auth.updateUser({ password: a });
  if (error) return { error: "Ce mot de passe n'a pas été accepté. Essayez-en un autre." };
  redirect("/admin");
}

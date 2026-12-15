"use server";
import { adminT } from "@/lib/admin/lang-server";
import type { FormState } from "@/lib/auth/session";
import { supabaseEnv } from "@/lib/env";
import { supabaseServer } from "@/lib/supabase/server";

export async function sendReset(_: FormState, form: FormData): Promise<FormState> {
  const t = await adminT();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email && supabaseEnv()) await (await supabaseServer()).auth.resetPasswordForEmail(email);
  // same answer whether the address exists or not, so nobody can probe for accounts
  return { ok: t("Si cette adresse a accès à l'admin, un lien vient de partir. Il est valable une heure.") };
}

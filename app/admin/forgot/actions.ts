"use server";
import { adminT } from "@/lib/admin/lang-server";
import type { FormState } from "@/lib/auth/session";
import { supabaseEnv } from "@/lib/env";
import { SITE_URL } from "@/lib/site";
import { createClient } from "@supabase/supabase-js";

export async function sendReset(_: FormState, form: FormData): Promise<FormState> {
  const t = await adminT();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const env = supabaseEnv();
  if (email && env) {
    // "implicit": the link then opens on any device. The cookie client's own way (PKCE) only works in
    // the browser that asked, and people read their e-mail on their phone (CON-459).
    const sb = createClient(env.url, env.anon, { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false } });
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${SITE_URL}/admin/auth/reset` });
    // not shown: it would tell which addresses have an account
    if (error) console.error("[sendReset]", error.code ?? error.status);
  }
  // same answer whether the address exists or not, so nobody can probe for accounts
  return { ok: t("Si cette adresse a accès à l'admin, un lien vient de partir. Il est valable une heure. Rien reçu ? Regardez dans les indésirables, puis réessayez dans une heure.") };
}

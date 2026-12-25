"use server";
import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/auth/access";
import { requireSignedIn, type FormState } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export type Enroll = { factorId: string; qr: string; secret: string } | { error: string };

/** a new authenticator for this person; unfinished ones are removed first */
export async function startEnroll(): Promise<Enroll> {
  await requireSignedIn();
  const t = await adminT();
  const sb = await supabaseServer();
  const { data: list } = await sb.auth.mfa.listFactors();
  if (list?.totp.some((f) => f.status === "verified")) return { error: t("Un code de sécurité est déjà activé sur ce compte.") };
  for (const f of list?.all ?? []) if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
  // names must be unique per person; the time keeps a second try from clashing
  const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Téléphone ${new Date().toISOString()}` });
  if (error || !data) return { error: t("Impossible de préparer le code. Rechargez la page.") };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyCode(_: FormState, form: FormData): Promise<FormState> {
  await requireSignedIn();
  const t = await adminT();
  const factorId = String(form.get("factorId") ?? "");
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: t("Le code a 6 chiffres.") };
  const { error } = await (await supabaseServer()).auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    if (error.status === 429) return { error: t("Trop d'essais. Attendez une minute avant de réessayer.") };
    return { error: t("Code incorrect ou expiré. Entrez le code affiché maintenant dans l'application.") };
  }
  redirect(safeNext(String(form.get("next") ?? "")));
}

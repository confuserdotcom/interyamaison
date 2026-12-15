import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { AuthFrame } from "../AuthFrame";
import { SignOutLink } from "../SignOutLink";
import { MfaForm } from "./MfaForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Code de sécurité") };
}

export default async function Mfa() {
  const t = await adminT();
  await requireSignedIn();
  const sb = await supabaseServer();
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect("/admin");
  const { data } = await sb.auth.mfa.listFactors();
  const factor = data?.totp.find((f) => f.status === "verified");
  if (!factor) redirect("/admin/mfa/setup");
  return (
    <AuthFrame title={t("Code de sécurité")} lead={t("Ouvrez votre application d'authentification et entrez le code affiché pour Interya.")} foot={<SignOutLink />}>
      <MfaForm factorId={factor.id} />
    </AuthFrame>
  );
}

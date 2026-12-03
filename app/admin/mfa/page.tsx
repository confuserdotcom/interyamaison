import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { AuthFrame } from "../AuthFrame";
import { SignOutLink } from "../SignOutLink";
import { MfaForm } from "./MfaForm";

export const metadata = { title: "Code de sécurité" };

export default async function Mfa() {
  await requireSignedIn();
  const sb = await supabaseServer();
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect("/admin");
  const { data } = await sb.auth.mfa.listFactors();
  const factor = data?.totp.find((f) => f.status === "verified");
  if (!factor) redirect("/admin/mfa/setup");
  return (
    <AuthFrame title="Code de sécurité" lead="Ouvrez votre application d'authentification et entrez le code affiché pour Interya." foot={<SignOutLink />}>
      <MfaForm factorId={factor.id} />
    </AuthFrame>
  );
}

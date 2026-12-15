import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { AuthFrame } from "../../AuthFrame";
import { SignOutLink } from "../../SignOutLink";
import { SetupForm } from "./SetupForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Activer le code de sécurité") };
}

export default async function Setup() {
  const t = await adminT();
  await requireSignedIn();
  const { data } = await (await supabaseServer()).auth.mfa.listFactors();
  if (data?.totp.some((f) => f.status === "verified")) redirect("/admin/mfa");
  return (
    <AuthFrame
      title={t("Activer le code de sécurité")}
      lead={t("Le compte gérant demande un code en plus du mot de passe. Il protège les réglages, l'équipe et les factures.")}
      foot={<SignOutLink />}
    >
      <SetupForm />
    </AuthFrame>
  );
}

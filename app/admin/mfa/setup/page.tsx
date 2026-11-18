import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { AuthFrame } from "../../AuthFrame";
import { SignOutLink } from "../../SignOutLink";
import { SetupForm } from "./SetupForm";

export const metadata = { title: "Activer le code de sécurité" };

export default async function Setup() {
  await requireStaff();
  const { data } = await (await supabaseServer()).auth.mfa.listFactors();
  if (data?.totp.some((f) => f.status === "verified")) redirect("/admin/mfa");
  return (
    <AuthFrame
      title="Activer le code de sécurité"
      lead="Le compte gérant demande un code en plus du mot de passe. Il protège les réglages, l'équipe et les factures."
      foot={<SignOutLink />}
    >
      <SetupForm />
    </AuthFrame>
  );
}

import { adminT } from "@/lib/admin/lang-server";
import { requirePasswordChange } from "@/lib/auth/session";
import { AuthFrame } from "../AuthFrame";
import { PasswordForm } from "./PasswordForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Choisir un mot de passe") };
}

export default async function Password() {
  await requirePasswordChange();
  const t = await adminT();
  return (
    <AuthFrame title={t("Choisir un mot de passe")} lead={t("Au moins 12 caractères. Une phrase courte que vous retenez facilement fait un bon mot de passe.")}>
      <PasswordForm />
    </AuthFrame>
  );
}

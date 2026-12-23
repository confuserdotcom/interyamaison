import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth/session";
import { Alert } from "../Alert";
import { AuthFrame, authLinkLook } from "../AuthFrame";
import { LoginForm } from "./LoginForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Connexion") };
}

export default async function Login({ searchParams }: { searchParams: Promise<{ link?: string; acces?: string }> }) {
  const t = await adminT();
  const { link, acces } = await searchParams;
  if (await getStaff()) redirect("/admin");
  const note =
    acces === "coupe" ? t("Votre accès a été coupé. Parlez-en au gérant.")
    : link === "expired" ? t("Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.")
    : null;
  return (
    <AuthFrame title={t("Connexion à l'admin")} foot={<Link className={authLinkLook} href="/admin/forgot">{t("Mot de passe oublié")}</Link>}>
      <div className="flex flex-col gap-4">
        {note && <Alert kind="bad">{note}</Alert>}
        <LoginForm />
      </div>
    </AuthFrame>
  );
}

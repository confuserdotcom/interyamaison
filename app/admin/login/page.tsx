import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth/session";
import { Alert } from "../Alert";
import { AuthFrame } from "../AuthFrame";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Connexion" };

export default async function Login({ searchParams }: { searchParams: Promise<{ link?: string; acces?: string }> }) {
  const { link, acces } = await searchParams;
  if (await getStaff()) redirect("/admin");
  const note =
    acces === "coupe" ? "Votre accès a été coupé. Parlez-en au gérant."
    : link === "expired" ? "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau."
    : null;
  return (
    <AuthFrame title="Connexion à l'admin" foot={<Link className="link" href="/admin/forgot">Mot de passe oublié</Link>}>
      <div className="stack">
        {note && <Alert kind="bad">{note}</Alert>}
        <LoginForm />
      </div>
    </AuthFrame>
  );
}

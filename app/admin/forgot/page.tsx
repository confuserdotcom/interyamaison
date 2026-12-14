"use client";
import Link from "next/link";
import { useActionState } from "react";
import { fieldLook, primaryLook } from "@/components/admin/ui/looks";
import { Alert } from "../Alert";
import { AuthFrame, authLinkLook } from "../AuthFrame";
import { Field } from "../Field";
import { sendReset } from "./actions";

export default function Forgot() {
  const [state, action, pending] = useActionState(sendReset, {});
  return (
    <AuthFrame
      title="Mot de passe oublié"
      lead="Entrez l'e-mail de votre compte. Vous recevrez un lien pour choisir un nouveau mot de passe."
      foot={<Link className={authLinkLook} href="/admin/login">Retour à la connexion</Link>}
    >
      <form action={action} className="flex flex-col gap-4">
        <Field id="forgot-email" label="E-mail">
          {(a) => <input {...a} name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required className={fieldLook} />}
        </Field>
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        <button className={`${primaryLook} w-full`} disabled={pending}>{pending ? "Envoi…" : "Recevoir un lien"}</button>
      </form>
    </AuthFrame>
  );
}

"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "../Alert";
import { AuthFrame } from "../AuthFrame";
import { sendReset } from "./actions";

export default function Forgot() {
  const [state, action, pending] = useActionState(sendReset, {});
  return (
    <AuthFrame
      title="Mot de passe oublié"
      lead="Entrez l'e-mail de votre compte. Vous recevrez un lien pour choisir un nouveau mot de passe."
      foot={<Link className="link" href="/admin/login">Retour à la connexion</Link>}
    >
      <form action={action} className="stack">
        <label>
          E-mail
          <input name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </label>
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        <button className="btn btn-block" disabled={pending}>{pending ? "Envoi…" : "Recevoir un lien"}</button>
      </form>
    </AuthFrame>
  );
}

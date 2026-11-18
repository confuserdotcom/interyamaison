"use client";
import { useActionState } from "react";
import { Alert } from "../Alert";
import { AuthFrame } from "../AuthFrame";
import { setPassword } from "./actions";

export default function Password() {
  const [state, action, pending] = useActionState(setPassword, {});
  return (
    <AuthFrame title="Choisir un mot de passe" lead="Au moins 12 caractères. Une phrase courte que vous retenez facilement fait un bon mot de passe.">
      <form action={action} className="stack" noValidate>
        <label>
          Nouveau mot de passe
          <input name="password" type="password" autoComplete="new-password" minLength={12} required />
        </label>
        <label>
          Encore une fois
          <input name="again" type="password" autoComplete="new-password" minLength={12} required />
        </label>
        {state.error && <Alert kind="bad">{state.error}</Alert>}
        <button className="btn btn-block" data-password disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer le mot de passe"}</button>
      </form>
    </AuthFrame>
  );
}

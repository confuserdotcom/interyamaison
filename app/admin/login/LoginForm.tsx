"use client";
import { useActionState } from "react";
import { Alert } from "../Alert";
import { signIn } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} className="stack">
      <label>
        E-mail
        <input name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </label>
      <label>
        Mot de passe
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className="btn btn-block" data-login disabled={pending}>{pending ? "Connexion…" : "Se connecter"}</button>
    </form>
  );
}

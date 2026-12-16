"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { fieldLook, primaryLook } from "@/components/admin/ui/looks";
import { Alert } from "../Alert";
import { Field } from "../Field";
import { signIn } from "./actions";

export function LoginForm() {
  const t = useT();
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field id="login-email" label="E-mail">
        {(a) => <input {...a} name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required className={fieldLook} />}
      </Field>
      <Field id="login-password" label={t("Mot de passe")}>
        {(a) => <input {...a} name="password" type="password" autoComplete="current-password" required className={fieldLook} />}
      </Field>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className={`${primaryLook} w-full`} data-login disabled={pending}>{pending ? t("Connexion…") : t("Se connecter")}</button>
    </form>
  );
}

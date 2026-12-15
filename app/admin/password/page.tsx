"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { fieldLook, primaryLook } from "@/components/admin/ui/looks";
import { Alert } from "../Alert";
import { AuthFrame } from "../AuthFrame";
import { Field } from "../Field";
import { setPassword } from "./actions";

export default function Password() {
  const t = useT();
  const [state, action, pending] = useActionState(setPassword, {});
  return (
    <AuthFrame title={t("Choisir un mot de passe")} lead={t("Au moins 12 caractères. Une phrase courte que vous retenez facilement fait un bon mot de passe.")}>
      <form action={action} className="flex flex-col gap-4" noValidate>
        <Field id="pw-new" label={t("Nouveau mot de passe")}>
          {(a) => <input {...a} name="password" type="password" autoComplete="new-password" minLength={12} required className={fieldLook} />}
        </Field>
        <Field id="pw-again" label={t("Encore une fois")}>
          {(a) => <input {...a} name="again" type="password" autoComplete="new-password" minLength={12} required className={fieldLook} />}
        </Field>
        {state.error && <Alert kind="bad">{state.error}</Alert>}
        <button className={`${primaryLook} w-full`} data-password disabled={pending}>{pending ? t("Enregistrement…") : t("Enregistrer le mot de passe")}</button>
      </form>
    </AuthFrame>
  );
}

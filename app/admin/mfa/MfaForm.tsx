"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { primaryLook } from "@/components/admin/ui/looks";
import { Alert } from "../Alert";
import { verifyCode } from "./actions";
import { CodeField } from "./CodeField";

export function MfaForm({ factorId, next }: { factorId: string; next: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(verifyCode, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <CodeField label={t("Code à 6 chiffres")} autoFocus />
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className={`${primaryLook} w-full`} data-verify disabled={pending}>{pending ? t("Vérification…") : t("Valider le code")}</button>
    </form>
  );
}

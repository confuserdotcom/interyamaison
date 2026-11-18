"use client";
import { useActionState } from "react";
import { Alert } from "../Alert";
import { verifyCode } from "./actions";
import { CodeField } from "./CodeField";

export function MfaForm({ factorId }: { factorId: string }) {
  const [state, action, pending] = useActionState(verifyCode, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="factorId" value={factorId} />
      <CodeField label="Code à 6 chiffres" autoFocus />
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className="btn btn-block" data-verify disabled={pending}>{pending ? "Vérification…" : "Valider le code"}</button>
    </form>
  );
}

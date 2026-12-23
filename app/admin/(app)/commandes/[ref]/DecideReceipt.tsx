"use client";
import { useActionState, useState } from "react";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { toInput } from "@/lib/money";
import { Alert } from "../../../Alert";
import { type PayState, decideReceipt } from "../actions";

/** confirm the money arrived, with its amount and date, or refuse with words the client will read */
export function DecideReceipt({ id, suggestedC, today }: { id: string; suggestedC: number; today: string }) {
  const t = useT();
  const [refusing, setRefusing] = useState(false);
  const [state, act, busy] = useActionState<PayState, FormData>(decideReceipt, { seq: 0 });
  return (
    <form onReset={keepTyped} action={act} className="panel stack" data-decide-receipt>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="do" value={refusing ? "refuse" : "confirm"} />
      <p className="help">{t("Un reçu peut être modifié ou envoyé deux fois : regardez d'abord que l'argent est bien arrivé.")}</p>
      {refusing ? (
        <label className="field">
          <span>{t("Pourquoi ? Le client lira ces mots.")}</span>
          <input name="reason" maxLength={300} required autoFocus />
        </label>
      ) : (
        <div className="grid-2">
          <label className="field"><span>{t("Montant reçu (MAD)")}</span><input name="amount" inputMode="decimal" defaultValue={toInput(suggestedC)} required /></label>
          <label className="field"><span>{t("Date")}</span><input type="date" name="received_on" defaultValue={today} max={today} required /></label>
        </div>
      )}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} aria-busy={busy}>{busy ? t("Enregistrement…") : refusing ? t("Refuser le reçu") : t("Confirmer le paiement")}</button>
        <button type="button" className="btn btn-quiet" onClick={() => setRefusing(!refusing)} disabled={busy}>{refusing ? t("Annuler") : t("Refuser…")}</button>
      </div>
    </form>
  );
}

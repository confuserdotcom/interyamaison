"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { ORDER_STATUS, PAYMENT_STATUS, orderStatuses } from "@/lib/admin/orders";
import { Alert } from "../../../Alert";
import { type OrderState, saveOrder } from "../actions";

export function OrderForm({ o }: { o: { ref: string; version: number; status: string; payment_status: string; paid: number; staff_note: string | null } }) {
  const t = useT();
  const [state, action, pending] = useActionState<OrderState, FormData>(saveOrder, { seq: 0 });
  return (
    <form action={action} className="card stack">
      <input type="hidden" name="ref" value={o.ref} />
      <input type="hidden" name="version" value={o.version} />
      <h2>{t("Suivi")}</h2>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="st">{t("Étape")}</label>
          <select id="st" name="status" defaultValue={o.status}>{orderStatuses.map((s) => <option key={s} value={s}>{t(ORDER_STATUS[s].label)}</option>)}</select>
        </div>
        <div className="field">
          <label className="label" htmlFor="ps">{t("Paiement")}</label>
          <select id="ps" name="payment_status" defaultValue={o.payment_status}>{Object.entries(PAYMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="paid">{t("Déjà encaissé (DH)")}</label>
        <input id="paid" name="paid" type="number" min={0} defaultValue={o.paid} inputMode="numeric" />
      </div>
      <div className="field">
        <label className="label" htmlFor="note">{t("Note interne")}</label>
        <p className="help">{t("Prix confirmé, date de pose, détail du client… Le client ne la voit pas.")}</p>
        <textarea id="note" name="staff_note" rows={4} defaultValue={o.staff_note ?? ""} />
      </div>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      {state.ok && <Alert kind="ok">{t(state.ok)}</Alert>}

      <button className="btn" disabled={pending}>{pending ? t("Enregistrement…") : t("Enregistrer")}</button>
    </form>
  );
}

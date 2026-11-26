"use client";
import { useActionState } from "react";
import { Alert } from "../../../Alert";
import { type SupplierState, saveSupplier } from "../actions";

export type SupplierValues = { id?: string; version?: number; name: string; phone: string; email: string; lead: string; note: string; active: boolean };

/** add a supplier, or change one (manager) */
export function SupplierForm({ v }: { v: SupplierValues }) {
  const [state, action, pending] = useActionState<SupplierState, FormData>(saveSupplier, { seq: 0 });
  const isNew = !v.id;
  // after a refusal, show what was typed: the fields remount with it (React empties a form after its action)
  const shown = state.values ? { ...v, ...state.values, active: isNew ? true : state.values.active } : v;
  return <Fields key={state.seq} v={shown} isNew={isNew} state={state} action={action} pending={pending} />;
}

function Fields({ v, isNew, state, action, pending }: { v: SupplierValues; isNew: boolean; state: SupplierState; action: (f: FormData) => void; pending: boolean }) {
  return (
    <form action={action} className="stack-s" noValidate data-supplier-form={v.id ?? "new"}>
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="version" value={v.version ?? 0} />
      <div className="grid-2">
        <label><span>Nom</span><input name="name" defaultValue={v.name} maxLength={120} required data-supplier-name /></label>
        <label><span>Téléphone</span><input name="phone" type="tel" defaultValue={v.phone} maxLength={40} data-supplier-phone /></label>
        <label><span>E-mail</span><input name="email" type="email" defaultValue={v.email} maxLength={200} /></label>
        <label><span>Délai de livraison, en jours</span><input name="lead" inputMode="numeric" defaultValue={v.lead} maxLength={3} data-supplier-lead /></label>
      </div>
      <label><span>Note</span><input name="note" defaultValue={v.note} maxLength={500} /></label>
      {!isNew && (
        <label className="check"><input type="checkbox" name="active" value="on" defaultChecked={v.active} /><span>Fournisseur actif</span></label>
      )}
      {isNew && <input type="hidden" name="active" value="on" />}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="row"><button className="btn btn-small" disabled={pending} data-supplier-save>{pending ? "Enregistrement…" : isNew ? "Ajouter le fournisseur" : "Enregistrer"}</button></div>
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { type BillingValues, VAT_RATES } from "@/lib/invoices/settingsForm";
import { SelectField } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type BillingState, saveBilling } from "./actions";

export function BillingForm({ initial, version, last, missing }: { initial: BillingValues; version: number; last: string | null; missing: string[] }) {
  const [state, action, pending] = useActionState<BillingState, FormData>(saveBilling, { seq: 0 });
  const v = state.values ?? initial;
  const e = state.errors ?? {};
  return (
    // keyed by the answer number: React empties a form after its action, so it is rebuilt from `values`
    <form key={state.seq} action={action} className="stack" noValidate>
      <input type="hidden" name="version" value={state.version ?? version} />
      {missing.length > 0 && !state.ok && (
        <p className="alert alert-note" role="status" data-missing>Pas de facture tant que ces mentions manquent : {missing.join(", ")}.</p>
      )}

      <section className="card stack" aria-labelledby="b-company">
        <div className="stack-s">
          <h2 id="b-company">Société</h2>
          <p className="help">Imprimé sur chaque facture. Une facture déjà émise garde les mentions de son jour.</p>
        </div>
        <div className="grid-2">
          <Field id="b-name" label="Raison sociale" error={e.legal_name}>{(a) => <input {...a} name="legal_name" defaultValue={v.legal_name} autoComplete="organization" maxLength={160} />}</Field>
          <Field id="b-form" label="Forme et capital" help="Par exemple SARL au capital de 100 000 MAD." error={e.legal_form}>
            {(a) => <input {...a} name="legal_form" defaultValue={v.legal_form} maxLength={160} />}
          </Field>
        </div>
        <Field id="b-address" label="Adresse du siège" error={e.address}>{(a) => <textarea {...a} name="address" rows={2} defaultValue={v.address} maxLength={300} />}</Field>
      </section>

      <section className="card stack" aria-labelledby="b-ids">
        <h2 id="b-ids">Identifiants</h2>
        <div className="grid-2">
          <Field id="b-ice" label="ICE" help="15 chiffres." error={e.ice}>{(a) => <input {...a} name="ice" inputMode="numeric" defaultValue={v.ice} autoComplete="off" />}</Field>
          <Field id="b-if" label="Identifiant fiscal (IF)" error={e.if_number}>{(a) => <input {...a} name="if_number" inputMode="numeric" defaultValue={v.if_number} autoComplete="off" />}</Field>
          <Field id="b-rc" label="Registre du commerce (RC)" help="Numéro et ville, par exemple 12345 Oujda." error={e.rc}>{(a) => <input {...a} name="rc" defaultValue={v.rc} maxLength={80} autoComplete="off" />}</Field>
          <Field id="b-patente" label="Patente (taxe professionnelle)" error={e.patente}>{(a) => <input {...a} name="patente" inputMode="numeric" defaultValue={v.patente} autoComplete="off" />}</Field>
        </div>
      </section>

      <section className="card stack" aria-labelledby="b-tax">
        <h2 id="b-tax">TVA et pied de page</h2>
        <SelectField
          label="Taux de TVA"
          hint="Les prix du site et des devis sont TTC ; la facture en tire le HT."
          error={e.vat_bp}
          name="vat_bp"
          defaultValue={String(v.vat_bp)}
          options={VAT_RATES.map((r) => ({ value: String(r), label: `${r / 100} %` }))}
          triggerProps={{ "data-vat": "" }}
        />
        <Field id="b-footer" label="Pied de page" help="Coordonnées bancaires (RIB), conditions de paiement." error={e.footer}>
          {(a) => <textarea {...a} name="footer" rows={2} defaultValue={v.footer} maxLength={400} />}
        </Field>
      </section>

      <div className="savebar">
        {state.error ? <Alert kind="bad">{state.error}</Alert>
          : state.ok ? <Alert kind="ok">{state.ok}</Alert>
          : <p className="meta" role="status">{last ?? "Rien d'enregistré pour l'instant."}</p>}
        <button className="btn" data-save disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
      </div>
    </form>
  );
}

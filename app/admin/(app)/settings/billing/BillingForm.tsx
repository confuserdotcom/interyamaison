"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { FormSection, SaveBar, SelectField, fieldLook, metaLook, primaryLook } from "@/components/admin/ui";
import { type BillingValues, VAT_RATES } from "@/lib/invoices/settingsForm";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type BillingState, saveBilling } from "./actions";

export function BillingForm({ initial, version, last, missing }: { initial: BillingValues; version: number; last: string | null; missing: string[] }) {
  const t = useT();
  const [state, action, pending] = useActionState<BillingState, FormData>(saveBilling, { seq: 0 });
  const v = state.values ?? initial;
  const e = state.errors ?? {};
  return (
    // keyed by the answer number: React empties a form after its action, so it is rebuilt from `values`
    <form key={state.seq} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="version" value={state.version ?? version} />
      {missing.length > 0 && !state.ok && (
        <p className="rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)]" role="status" data-missing>
          {t("Pas de facture tant que ces mentions manquent : {list}.", { list: missing.join(", ") })}
        </p>
      )}

      <FormSection title={t("Société")} hint={t("Imprimé sur chaque facture. Une facture déjà émise garde les mentions de son jour.")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="b-name" label={t("Raison sociale")} help={t("Le nom légal, tel qu'au registre du commerce.")} error={e.legal_name}>
            {(a) => <input {...a} name="legal_name" defaultValue={v.legal_name} autoComplete="organization" maxLength={160} className={fieldLook} />}
          </Field>
          <Field id="b-form" label={t("Forme et capital")} help={t("Par exemple SARL au capital de 100 000 MAD.")} error={e.legal_form}>
            {(a) => <input {...a} name="legal_form" defaultValue={v.legal_form} maxLength={160} className={fieldLook} />}
          </Field>
        </div>
        <Field id="b-address" label={t("Adresse du siège")} error={e.address}>
          {(a) => <textarea {...a} name="address" rows={2} defaultValue={v.address} maxLength={300} className={`${fieldLook} min-h-[88px] py-2`} />}
        </Field>
      </FormSection>

      <FormSection title={t("Identifiants")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="b-ice" label={t("ICE")} help={t("15 chiffres.")} error={e.ice}>
            {(a) => <input {...a} name="ice" inputMode="numeric" defaultValue={v.ice} autoComplete="off" className={fieldLook} />}
          </Field>
          <Field id="b-if" label={t("Identifiant fiscal (IF)")} help={t("Sur l'attestation d'identification fiscale.")} error={e.if_number}>
            {(a) => <input {...a} name="if_number" inputMode="numeric" defaultValue={v.if_number} autoComplete="off" className={fieldLook} />}
          </Field>
          <Field id="b-rc" label={t("Registre du commerce (RC)")} help={t("Numéro et ville, par exemple 12345 Oujda.")} error={e.rc}>
            {(a) => <input {...a} name="rc" defaultValue={v.rc} maxLength={80} autoComplete="off" className={fieldLook} />}
          </Field>
          <Field id="b-patente" label={t("Patente (taxe professionnelle)")} help={t("Le numéro sur l'avis de taxe professionnelle.")} error={e.patente}>
            {(a) => <input {...a} name="patente" inputMode="numeric" defaultValue={v.patente} autoComplete="off" className={fieldLook} />}
          </Field>
        </div>
      </FormSection>

      <FormSection title={t("TVA et pied de page")}>
        <SelectField
          label={t("Taux de TVA")}
          hint={t("Les prix du site et des devis sont TTC ; la facture en tire le HT.")}
          error={e.vat_bp}
          name="vat_bp"
          defaultValue={String(v.vat_bp)}
          options={VAT_RATES.map((r) => ({ value: String(r), label: `${r / 100} %` }))}
          triggerProps={{ "data-vat": "" }}
        />
        <Field id="b-footer" label={t("Pied de page")} help={t("Coordonnées bancaires (RIB), conditions de paiement.")} error={e.footer}>
          {(a) => <textarea {...a} name="footer" rows={2} defaultValue={v.footer} maxLength={400} className={`${fieldLook} min-h-[88px] py-2`} />}
        </Field>
      </FormSection>

      <SaveBar>
        {state.error ? <Alert kind="bad" className="sm:mr-auto">{state.error}</Alert>
          : state.ok ? <Alert kind="ok" className="sm:mr-auto">{state.ok}</Alert>
          : <p className={`${metaLook} sm:mr-auto`} role="status">{last ?? t("Rien d'enregistré pour l'instant.")}</p>}
        <button className={`${primaryLook} max-sm:w-full`} data-save disabled={pending}>{pending ? t("Enregistrement…") : t("Enregistrer")}</button>
      </SaveBar>
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { useT } from "@/app/admin/Providers";
import { FormSection, NumberField, SaveBar, metaLook, primaryLook } from "@/components/admin/ui";
import type { Settings } from "@/lib/assistant/figures";
import { Alert } from "../../../Alert";
import { type CapsState, saveAssistantSettings } from "./actions";

/** the daily caps, the month's budget and the dollar rate: the owner sets them, the manager reads them */
export function CapsForm({ initial, version, last, owner }: { initial: Settings; version: number; last: string | null; owner: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState<CapsState, FormData>(saveAssistantSettings, { seq: 0 });
  const e = state.errors ?? {};
  const v = state.values ?? { person: initial.person_day_cents / 100, company: initial.company_day_cents / 100, month: initial.month_cents / 100, rate: initial.mad_per_usd_c / 100 };
  const off = !owner;
  return (
    // keyed by the answer number: React empties a form after its action, so it is rebuilt from `values`
    <form key={state.seq} action={action} className="flex flex-col gap-4" noValidate data-caps>
      <input type="hidden" name="version" value={state.version ?? version} />
      <FormSection title={t("Limites")} hint={t("En dollars, comme la facture. Une limite du jour atteinte arrête l'assistant jusqu'au lendemain ; le reste de l'admin continue.")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={t("Par personne et par jour")} hint={t("0 arrête l'assistant.")} unit="$" name="person" defaultValue={v.person} min={0} max={1000} step={0.5} disabled={off} error={e.person} controlProps={{ "data-cap": "person" }} />
          <NumberField label={t("Tout l'atelier, par jour")} hint={t("0 arrête l'assistant.")} unit="$" name="company" defaultValue={v.company} min={0} max={1000} step={0.5} disabled={off} error={e.company} controlProps={{ "data-cap": "company" }} />
          <NumberField label={t("Budget du mois")} hint={t("Prévient à 80 %, n'arrête rien.")} unit="$" name="month" defaultValue={v.month} min={1} max={10000} step={0.5} disabled={off} error={e.month} controlProps={{ "data-cap": "month" }} />
          <NumberField label={t("Un dollar vaut")} hint={t("Sert seulement à afficher les montants en dirhams.")} unit="MAD" name="rate" defaultValue={v.rate} min={1} max={100} step={0.01} largeStep={1} disabled={off} error={e.rate} controlProps={{ "data-cap": "rate" }} />
        </div>
      </FormSection>
      {owner ? (
        <SaveBar>
          {state.error ? <Alert kind="bad" className="sm:mr-auto">{state.error}</Alert>
            : state.ok ? <Alert kind="ok" className="sm:mr-auto">{state.ok}</Alert>
            : <p className={`${metaLook} sm:mr-auto`} role="status">{last ?? t("Réglages de départ, jamais modifiés.")}</p>}
          <button className={`${primaryLook} max-sm:w-full`} data-save disabled={pending}>{pending ? t("Enregistrement…") : t("Enregistrer")}</button>
        </SaveBar>
      ) : <p className={metaLook} data-caps-readonly>{t("Seul le propriétaire change ces limites.")}{last && ` ${last}`}</p>}
    </form>
  );
}

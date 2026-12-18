"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { ChoiceCards, legendLook } from "@/components/admin/ui";
import { EMPTY } from "@/lib/requests/enter";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type EnterState, enterRequest } from "./actions";

/** the form on "Nouvelle demande": typed values survive a refused save */
export function EnterForm() {
  const t = useT();
  const [state, act, busy] = useActionState<EnterState, FormData>(enterRequest, { seq: 0 });
  const v = state.values ?? EMPTY;
  const e = (k: keyof NonNullable<EnterState["errors"]>) => { const m = state.errors?.[k]; return m ? t(m) : undefined; };
  const channels = [
    ["phone", t("Téléphone")], ["showroom", t("Showroom")], ["whatsapp", t("WhatsApp")], ["other", t("Autre")],
  ] as const;
  return (
    <form key={state.seq} action={act} className="card stack" aria-labelledby="h-enter" data-enter-form noValidate>
      <h2 id="h-enter">{t("Le client")}</h2>
      <fieldset className="flex flex-col gap-2" data-enter-channel>
        <legend className={legendLook}>{t("Comment il a demandé")}</legend>
        {/* four short words: a wrapping row, not an even grid */}
        <ChoiceCards name="channel" value={v.channel} className="flex flex-wrap gap-2 [&>label]:px-4" choices={channels.map(([value, label]) => ({ value, label }))} />
      </fieldset>
      <div className="grid-2">
        <Field id="e-name" label={t("Nom")} error={e("name")}>{(a) => <input {...a} name="name" defaultValue={v.name} maxLength={120} autoComplete="off" autoFocus />}</Field>
        <Field id="e-phone" label={t("Téléphone")} help={t("Un client déjà connu est retrouvé par son numéro.")} error={e("phone")}>
          {(a) => <input {...a} name="phone" type="tel" inputMode="tel" defaultValue={v.phone} maxLength={40} autoComplete="off" />}
        </Field>
        <Field id="e-email" label={t("E-mail (facultatif)")} error={e("email")}>{(a) => <input {...a} name="email" type="email" defaultValue={v.email} maxLength={160} autoComplete="off" />}</Field>
        <Field id="e-city" label={t("Ville (facultatif)")}>{(a) => <input {...a} name="city" defaultValue={v.city} maxLength={80} />}</Field>
      </div>
      <h2>{t("Sa demande")}</h2>
      <Field id="e-message" label={t("Ce qu'il veut")} help={t("La pièce, la finition, l'endroit, le délai : ses mots, tels qu'il les a dits.")} error={e("message")}>
        {(a) => <textarea {...a} name="message" rows={4} defaultValue={v.message} maxLength={3900} />}
      </Field>
      <div className="grid-2">
        <Field id="e-width" label={t("Largeur en cm (si connue)")} error={e("width")}>{(a) => <input {...a} name="width" inputMode="numeric" defaultValue={v.width} maxLength={6} autoComplete="off" />}</Field>
        <Field id="e-height" label={t("Hauteur en cm (si connue)")} error={e("height")}>{(a) => <input {...a} name="height" inputMode="numeric" defaultValue={v.height} maxLength={6} autoComplete="off" />}</Field>
      </div>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      <div className="row"><button className="btn" disabled={busy} data-enter-save>{busy ? t("Enregistrement…") : t("Enregistrer la demande")}</button></div>
    </form>
  );
}

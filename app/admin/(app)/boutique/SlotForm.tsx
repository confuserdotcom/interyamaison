"use client";
import { useT } from "@/app/admin/Providers";
import { startTransition, useActionState } from "react";
import { FormField, cardLook, fieldLook, primaryLook, quietLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { type SlotState, saveSlot } from "./actions";

export type SlotView = {
  /** the stored day, YYYY-MM-DD, or "" */
  week: string;
  /** today in Oujda, YYYY-MM-DD: "Cette semaine" and the earliest day the picker offers */
  today: string;
  /** when it was last saved, already written in the admin's language; null when never */
  updated: string | null;
  /** the sentence the site shows now, in the admin's language; null when it shows nothing */
  line: string | null;
  /** why nothing shows: nothing set, not updated for 14 days, or the week is over */
  hidden: "none" | "stale" | "past" | null;
};

/**
 * Prochain créneau à l'atelier (CON-388): the week the atelier can start a new made-to-order
 * piece. Its own small form, so saving it never sends the rest of the shop settings, and the
 * "updated on" line means this date was looked at.
 */
export function SlotForm({ v }: { v: SlotView }) {
  const t = useT();
  const [state, action, pending] = useActionState<SlotState, FormData>(saveSlot, { seq: 0 });
  return (
    <form
      // onSubmit, not `action`, so a refusal keeps the date typed; the two quiet buttons send their own value
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const sent = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-week");
        if (sent !== null && sent !== undefined) f.set("week", sent);
        startTransition(() => action(f));
      }}
      className={`${cardLook} mb-4`}
      data-slot-form
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{t("Prochain créneau à l’atelier")}</h2>
        <p className="text-sm text-[var(--color-text-secondary)]">
          {t("La semaine où l’atelier peut commencer une nouvelle pièce sur commande. Affiché sur les fiches produit et à la commande, et caché tout seul si la semaine est passée ou s’il n’est pas mis à jour pendant 14 jours.")}
        </p>
      </div>

      <FormField label={t("Semaine libre (n’importe quel jour de la semaine)")} className="sm:max-w-60">
        <input key={v.week} name="week" type="date" min={v.today} defaultValue={v.week} className={fieldLook} />
      </FormField>

      <p className="text-sm" data-slot-status>
        {v.line
          ? <>{t("Sur le site :")} <span className="font-medium">« {v.line} »</span></>
          : <span className="text-[var(--color-text-secondary)]">{v.hidden === "stale" ? t("Caché sur le site : pas mis à jour depuis 14 jours. Enregistrez pour le remettre.") : v.hidden === "past" ? t("Caché sur le site : cette semaine est passée.") : t("Rien n’est affiché sur le site.")}</span>}
        {v.updated && <span className="block text-[var(--color-text-secondary)]">{t("Mis à jour le {when}", { when: v.updated })}</span>}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center" aria-live="polite">
        <button className={`${primaryLook} max-sm:w-full`} disabled={pending} data-slot-save>{pending ? t("Enregistrement…") : t("Enregistrer le créneau")}</button>
        <button className={`${quietLook} max-sm:w-full`} disabled={pending} data-week={v.today} data-slot-now>{t("Cette semaine")}</button>
        {v.week && <button className={`${quietLook} max-sm:w-full`} disabled={pending} data-week="" data-slot-clear>{t("Ne rien afficher")}</button>}
        {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
        {state.ok && !pending && <Alert kind="ok">{t(state.ok)}</Alert>}
      </div>
    </form>
  );
}

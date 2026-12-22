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
  /** the week worked out from the production board (CON-409); "failed" when the board could not be read */
  suggested: SlotSuggested | "failed" | null;
};

export type SlotSuggested = {
  /** Monday of the suggested week, YYYY-MM-DD: what "Utiliser" saves */
  monday: string;
  thisWeek: boolean;
  /** "4 janvier" / "4 January", in the admin's language */
  day: string;
  /** orders counted, and those left out because their dates cannot be read */
  counted: number;
  skipped: number;
  /** orders the atelier makes at once */
  atOnce: number;
  /** the site already shows this week */
  same: boolean;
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

      {v.suggested === "failed"
        ? <p className="text-sm text-[var(--color-text-secondary)]" data-slot-suggestion>{t("Pas de suggestion : l’atelier n’a pas pu être lu. Rechargez la page.")}</p>
        : v.suggested && <Suggested s={v.suggested} pending={pending} />}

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

/**
 * The week worked out from the orders in the workshop (CON-409). Only a suggestion: "Utiliser"
 * saves it like any week the owner picks, and nothing reaches the site before that.
 */
function Suggested({ s, pending }: { s: SlotSuggested; pending: boolean }) {
  const t = useT();
  const from = s.counted === 0
    ? t("Aucune commande à lancer ou en fabrication.")
    : t(s.counted === 1 ? "D’après {n} commande à lancer ou en fabrication ; l’atelier en fait {at} à la fois, environ une semaine chacune." : "D’après {n} commandes à lancer ou en fabrication ; l’atelier en fait {at} à la fois, environ une semaine chacune.", { n: s.counted, at: s.atOnce });
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-[var(--color-background-muted)] p-3 sm:flex-row sm:items-center sm:justify-between" data-slot-suggestion>
      <p className="text-sm">
        <span className="font-medium">{s.thisWeek ? t("Suggéré : cette semaine") : t("Suggéré : semaine du {day}", { day: s.day })}</span>
        <span className="block text-[var(--color-text-secondary)]">
          {from}
          {s.skipped > 0 && <> {t(s.skipped === 1 ? "{n} commande sans date lisible n’est pas comptée." : "{n} commandes sans date lisible ne sont pas comptées.", { n: s.skipped })}</>}
        </span>
      </p>
      {s.same
        ? <span className="text-sm text-[var(--color-text-secondary)]">{t("C’est déjà la semaine affichée.")}</span>
        : <button className={`${quietLook} max-sm:w-full shrink-0`} disabled={pending} data-week={s.monday} data-slot-use>{t("Utiliser cette semaine")}</button>}
    </div>
  );
}

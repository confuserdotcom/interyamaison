"use client";
import { useActionState } from "react";
import { FormSection, SaveBar, fieldLook, legendLook, metaLook, primaryLook } from "@/components/admin/ui";
import { type ArticleValues, STATUS_LABEL } from "@/lib/admin/journalForm";
import { journalStatuses } from "@/lib/journal";
import { followTitle, slugProps } from "../../../followTitle";
import { roomSlugs } from "@/lib/roomPages";
import { ROOM_LABELS } from "@/lib/shop/catalog";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type ArticleState, saveArticle } from "../actions";

const BODY_HELP = "Une ligne qui commence par « ## » est un intertitre. Laissez une ligne vide entre deux paragraphes.";

export function ArticleForm({ id, version, initial, ok }: { id?: string; version?: number; initial: ArticleValues; ok?: boolean }) {
  const [state, action, pending] = useActionState<ArticleState, FormData>(saveArticle, { seq: 0, ...(ok ? { ok: "Article créé." } : {}) });
  const v = state.values ?? initial;
  const e = state.errors ?? {};
  return (
    <form key={state.seq} action={action} className="flex flex-col gap-4" noValidate data-article-form>
      {id && <input type="hidden" name="id" value={id} />}
      {version != null && <input type="hidden" name="version" value={version} />}

      <FormSection title="Publication">
        <fieldset className="flex flex-col gap-2">
          <legend className={legendLook}>Où en est l&apos;article</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {journalStatuses.map((s) => (
              <label
                key={s}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-surface)] px-3.5 text-sm font-medium text-[var(--color-text-primary)] hover:border-[var(--color-border-emphasized)] has-checked:border-[var(--color-accent)] has-checked:ring-1 has-checked:ring-[var(--color-accent)]"
              >
                <input type="radio" name="status" value={s} defaultChecked={v.status === s} className="size-4 shrink-0 accent-[var(--color-accent)]" />
                <span>{STATUS_LABEL[s]}</span>
              </label>
            ))}
          </div>
          <p className={metaLook}>« Relu » seulement quand quelqu&apos;un de l&apos;atelier a lu l&apos;article en entier : il entre alors dans Google.</p>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="slug" label="Adresse" help={id ? "Ne change plus : le lien a pu être partagé." : "Se remplit à partir du titre. À changer seulement pour la raccourcir."} error={e.slug}>
            {(a) => <input {...a} name="slug" defaultValue={v.slug} readOnly={!!id} {...slugProps(v.slug, v.title_fr)} autoCapitalize="none" spellCheck={false} className={fieldLook} />}
          </Field>
          <Field id="published_on" label="Date" error={e.published_on}>
            {(a) => <input {...a} name="published_on" type="date" defaultValue={v.published_on} className={fieldLook} />}
          </Field>
        </div>
        <Field id="room" label="Pièce liée" help="Un lien vers la page de la pièce en fin d'article, et sa photo en couverture." error={e.room}>
          {(a) => (
            <select {...a} name="room" defaultValue={v.room} className={fieldLook}>
              <option value="">Aucune</option>
              {roomSlugs.map((r) => <option key={r} value={r}>{ROOM_LABELS[r].fr}</option>)}
            </select>
          )}
        </Field>
      </FormSection>

      <FormSection title="En français">
        <Field id="title_fr" label="Titre" error={e.title_fr}>
          {(a) => <input {...a} name="title_fr" defaultValue={v.title_fr} maxLength={140} onChange={(ev) => followTitle(ev.currentTarget)} className={fieldLook} />}
        </Field>
        <Field id="description_fr" label="Résumé" help="Deux phrases, montrées dans la liste et par Google." error={e.description_fr}>
          {(a) => <textarea {...a} name="description_fr" rows={2} defaultValue={v.description_fr} maxLength={300} className={`${fieldLook} min-h-[88px] py-2`} />}
        </Field>
        <Field id="body_fr" label="Texte" help={BODY_HELP} error={e.body_fr}>
          {(a) => <textarea {...a} name="body_fr" rows={14} defaultValue={v.body_fr} className={`${fieldLook} min-h-[240px] py-2`} />}
        </Field>
      </FormSection>

      <FormSection title={<span lang="fr">En anglais</span>} hint={<span lang="fr">Facultatif tant que l&apos;article est caché.</span>} lang="en">
        <Field id="title_en" label="Title" error={e.title_en}>
          {(a) => <input {...a} name="title_en" defaultValue={v.title_en} maxLength={140} className={fieldLook} />}
        </Field>
        <Field id="description_en" label="Summary" error={e.description_en}>
          {(a) => <textarea {...a} name="description_en" rows={2} defaultValue={v.description_en} maxLength={300} className={`${fieldLook} min-h-[88px] py-2`} />}
        </Field>
        <Field id="body_en" label="Text" error={e.body_en}>
          {(a) => <textarea {...a} name="body_en" rows={14} defaultValue={v.body_en} className={`${fieldLook} min-h-[240px] py-2`} />}
        </Field>
      </FormSection>

      <SaveBar>
        {state.error && <Alert kind="bad" className="sm:mr-auto">{state.error}</Alert>}
        {state.ok && <Alert kind="ok" className="sm:mr-auto">{state.ok}</Alert>}
        <button className={`${primaryLook} max-sm:w-full`} disabled={pending} data-article-save>{pending ? "Enregistrement…" : "Enregistrer"}</button>
      </SaveBar>
    </form>
  );
}

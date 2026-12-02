"use client";
import { useActionState } from "react";
import { type ArticleValues, STATUS_LABEL } from "@/lib/admin/journalForm";
import { journalStatuses } from "@/lib/journal";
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
    <form key={state.seq} action={action} className="stack" noValidate data-article-form>
      {id && <input type="hidden" name="id" value={id} />}
      {version != null && <input type="hidden" name="version" value={version} />}

      <section className="card stack">
        <h2>Publication</h2>
        <fieldset className="stack-s">
          <legend className="label">Où en est l&apos;article</legend>
          <div className="choices">
            {journalStatuses.map((s) => (
              <label key={s} className="choice">
                <input type="radio" name="status" value={s} defaultChecked={v.status === s} /><span>{STATUS_LABEL[s]}</span>
              </label>
            ))}
          </div>
          <p className="help">« Relu » seulement quand quelqu&apos;un de l&apos;atelier a lu l&apos;article en entier : il entre alors dans Google.</p>
        </fieldset>
        <div className="grid-2">
          <Field id="slug" label="Adresse" help={id ? "Ne change plus : le lien a pu être partagé." : "ex. miroir-entree-etroite"} error={e.slug}>
            {(a) => <input {...a} name="slug" defaultValue={v.slug} readOnly={!!id} autoCapitalize="none" spellCheck={false} />}
          </Field>
          <Field id="published_on" label="Date" error={e.published_on}>{(a) => <input {...a} name="published_on" type="date" defaultValue={v.published_on} />}</Field>
        </div>
        <Field id="room" label="Pièce liée" help="Un lien vers la page de la pièce en fin d'article, et sa photo en couverture." error={e.room}>
          {(a) => (
            <select {...a} name="room" defaultValue={v.room}>
              <option value="">Aucune</option>
              {roomSlugs.map((r) => <option key={r} value={r}>{ROOM_LABELS[r].fr}</option>)}
            </select>
          )}
        </Field>
      </section>

      <section className="card stack">
        <h2>En français</h2>
        <Field id="title_fr" label="Titre" error={e.title_fr}>{(a) => <input {...a} name="title_fr" defaultValue={v.title_fr} maxLength={140} />}</Field>
        <Field id="description_fr" label="Résumé" help="Deux phrases, montrées dans la liste et par Google." error={e.description_fr}>
          {(a) => <textarea {...a} name="description_fr" rows={2} defaultValue={v.description_fr} maxLength={300} />}
        </Field>
        <Field id="body_fr" label="Texte" help={BODY_HELP} error={e.body_fr}>{(a) => <textarea {...a} name="body_fr" rows={14} defaultValue={v.body_fr} />}</Field>
      </section>

      <section className="card stack" lang="en">
        <h2 lang="fr">En anglais</h2>
        <p className="help" lang="fr">Facultatif tant que l&apos;article est caché.</p>
        <Field id="title_en" label="Title" error={e.title_en}>{(a) => <input {...a} name="title_en" defaultValue={v.title_en} maxLength={140} />}</Field>
        <Field id="description_en" label="Summary" error={e.description_en}>
          {(a) => <textarea {...a} name="description_en" rows={2} defaultValue={v.description_en} maxLength={300} />}
        </Field>
        <Field id="body_en" label="Text" error={e.body_en}>{(a) => <textarea {...a} name="body_en" rows={14} defaultValue={v.body_en} />}</Field>
      </section>

      {state.error && <Alert kind="bad">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="savebar"><button className="btn" disabled={pending} data-article-save>{pending ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  );
}

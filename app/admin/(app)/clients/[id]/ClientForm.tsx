"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState, useState, useTransition } from "react";
import { ConfirmDialog, toast } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type ClientValues, saveClient, setBlocked } from "../actions";

export function ClientForm({ id, version, values }: { id: string; version: number; values: ClientValues }) {
  const t = useT();
  const [state, act, busy] = useActionState(saveClient, { seq: 0, version, values });
  // typed values survive a refused save; a newer version from the page wins after a good one
  const v = state.values ?? values;
  const ver = state.ok || state.seq === 0 ? Math.max(version, state.version) : state.version;
  return (
    <form key={state.seq} action={act} className="card stack" aria-labelledby="h-card" data-client-form noValidate>
      <h2 id="h-card">{t("Fiche")}</h2>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={ver} />
      <div className="grid-2">
        <Field id="c-name" label={t("Nom")} error={state.errors?.name && t(state.errors.name)}>{(a) => <input {...a} name="name" defaultValue={v.name} maxLength={120} autoComplete="off" />}</Field>
        <Field id="c-email" label="E-mail" error={state.errors?.email && t(state.errors.email)}>{(a) => <input {...a} name="email" type="email" defaultValue={v.email} maxLength={160} autoComplete="off" />}</Field>
        <Field id="c-city" label={t("Ville")}>{(a) => <input {...a} name="city" defaultValue={v.city} maxLength={80} />}</Field>
        <Field id="c-kind" label={t("Type")}>{(a) => (
          <select {...a} name="kind" defaultValue={v.kind}>
            <option value="private">{t("Particulier")}</option>
            <option value="pro">{t("Professionnel")}</option>
          </select>
        )}</Field>
        <Field id="c-lang" label={t("Langue des messages")}>{(a) => (
          <select {...a} name="lang" defaultValue={v.lang}>
            <option value="fr">{t("Français")}</option>
            <option value="en">{t("Anglais")}</option>
          </select>
        )}</Field>
      </div>
      <Field id="c-notes" label={t("Notes")} help={t("Visibles par l'équipe seulement.")}>{(a) => <textarea {...a} name="notes" rows={3} defaultValue={v.notes} maxLength={4000} />}</Field>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      {state.ok && <Alert kind="ok">{t(state.ok)}</Alert>}
      <div className="row"><button className="btn" disabled={busy}>{busy ? t("Enregistrement…") : t("Enregistrer la fiche")}</button></div>
    </form>
  );
}

export function BlockButton({ id, blocked }: { id: string; blocked: boolean }) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, run] = useTransition();
  // one place for both directions; blocking offers an Undo in the toast, since it is easy to take back
  const go = async (b: boolean) => {
    const r = await setBlocked(id, b);
    setError(r.error);
    if (!r.error) {
      toast(b ? t("Client bloqué") : t("Client débloqué"), b ? { action: { label: t("Annuler"), onAction: () => { void setBlocked(id, false); } } } : undefined);
    }
  };
  return (
    <div className="stack-s">
      {blocked ? (
        <div className="row"><button type="button" className="btn btn-quiet btn-small" data-unblock disabled={busy} onClick={() => run(() => go(false))}>{t("Débloquer")}</button></div>
      ) : (
        <div className="row"><button type="button" className="btn btn-danger btn-small" data-block onClick={() => setConfirm(true)}>{t("Bloquer ce client")}</button></div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        tone="danger"
        title={t("Bloquer ce client ?")}
        description={t("Ses prochaines demandes iront directement dans « Indésirables ». Vous pouvez le débloquer à tout moment.")}
        confirmLabel={t("Confirmer le blocage")}
        confirmProps={{ "data-block-confirm": "" }}
        onConfirm={() => go(true)}
      />
      {error && <Alert kind="bad">{t(error)}</Alert>}

    </div>
  );
}

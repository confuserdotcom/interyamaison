"use client";
import { useActionState, useState, useTransition } from "react";
import { ConfirmDialog, toast } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type ClientValues, saveClient, setBlocked } from "../actions";

export function ClientForm({ id, version, values }: { id: string; version: number; values: ClientValues }) {
  const [state, act, busy] = useActionState(saveClient, { seq: 0, version, values });
  // typed values survive a refused save; a newer version from the page wins after a good one
  const v = state.values ?? values;
  const ver = state.ok || state.seq === 0 ? Math.max(version, state.version) : state.version;
  return (
    <form key={state.seq} action={act} className="card stack" aria-labelledby="h-card" data-client-form noValidate>
      <h2 id="h-card">Fiche</h2>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={ver} />
      <div className="grid-2">
        <Field id="c-name" label="Nom" error={state.errors?.name}>{(a) => <input {...a} name="name" defaultValue={v.name} maxLength={120} autoComplete="off" />}</Field>
        <Field id="c-email" label="E-mail" error={state.errors?.email}>{(a) => <input {...a} name="email" type="email" defaultValue={v.email} maxLength={160} autoComplete="off" />}</Field>
        <Field id="c-city" label="Ville">{(a) => <input {...a} name="city" defaultValue={v.city} maxLength={80} />}</Field>
        <Field id="c-kind" label="Type">{(a) => (
          <select {...a} name="kind" defaultValue={v.kind}>
            <option value="private">Particulier</option>
            <option value="pro">Professionnel</option>
          </select>
        )}</Field>
        <Field id="c-lang" label="Langue des messages">{(a) => (
          <select {...a} name="lang" defaultValue={v.lang}>
            <option value="fr">Français</option>
            <option value="en">Anglais</option>
          </select>
        )}</Field>
      </div>
      <Field id="c-notes" label="Notes" help="Visibles par l'équipe seulement.">{(a) => <textarea {...a} name="notes" rows={3} defaultValue={v.notes} maxLength={4000} />}</Field>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="row"><button className="btn" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer la fiche"}</button></div>
    </form>
  );
}

export function BlockButton({ id, blocked }: { id: string; blocked: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, run] = useTransition();
  // one place for both directions; blocking offers an Undo in the toast, since it is easy to take back
  const go = async (b: boolean) => {
    const r = await setBlocked(id, b);
    setError(r.error);
    if (!r.error) {
      toast(b ? "Client bloqué" : "Client débloqué", b ? { action: { label: "Annuler", onAction: () => { void setBlocked(id, false); } } } : undefined);
    }
  };
  return (
    <div className="stack-s">
      {blocked ? (
        <div className="row"><button type="button" className="btn btn-quiet btn-small" data-unblock disabled={busy} onClick={() => run(() => go(false))}>Débloquer</button></div>
      ) : (
        <div className="row"><button type="button" className="btn btn-danger btn-small" data-block onClick={() => setConfirm(true)}>Bloquer ce client</button></div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        tone="danger"
        title="Bloquer ce client ?"
        description="Ses prochaines demandes iront directement dans « Indésirables ». Vous pouvez le débloquer à tout moment."
        confirmLabel="Confirmer le blocage"
        confirmProps={{ "data-block-confirm": "" }}
        onConfirm={() => go(true)}
      />
      {error && <Alert kind="bad">{error}</Alert>}
    </div>
  );
}

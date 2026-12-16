"use client";
import { useT } from "@/app/admin/Providers";
import { Camera, LifeBuoy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { ChoiceCards, choiceGridLook } from "@/components/admin/ui";
import { CASE_KIND, CASE_STATUS, type CaseKind, type CaseStatus } from "@/lib/aftersales/labels";
import { toInput } from "@/lib/money";
import { Alert } from "../../Alert";
import { shrink } from "../orders/[number]/PhotoCard";
import { type CaseState, openCase, saveCase, saveCasePhoto, startCasePhoto } from "./actions";

const start: CaseState = { seq: 0 };

/** on the order page: open a case in two fields; the warranty is worked out by the database */
export function OpenCase({ orderId }: { orderId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(openCase, start);
  if (!open) {
    return (
      <div>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(true)} data-case-new>
          <LifeBuoy aria-hidden="true" strokeWidth={1.75} />{t("Ouvrir un dossier SAV")}
        </button>
      </div>
    );
  }
  return (
    <form action={act} className="panel stack" data-case-form key={state.seq}>
      <input type="hidden" name="order" value={orderId} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>{t("Type de problème")}</span>
        <select name="kind" defaultValue={state.values?.kind || "glass"} required>
          {(Object.keys(CASE_KIND) as CaseKind[]).map((k) => <option key={k} value={k}>{t(CASE_KIND[k])}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{t("Ce que dit le client")}</span>
        <textarea name="description" rows={3} maxLength={2000} required autoFocus defaultValue={state.values?.description} placeholder={t("Ex. : la bande LED du bas ne s'allume plus depuis une semaine.")} />
      </label>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? t("Ouverture…") : t("Ouvrir le dossier")}</button>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

/** the case's state, what was done and what it cost */
export function CaseEdit({ c }: { c: { id: string; version: number; kind: CaseKind; status: CaseStatus; description: string; resolution: string | null; cost_c: number } }) {
  const t = useT();
  const [state, act, busy] = useActionState(saveCase, start);
  const [status, setStatus] = useState<CaseStatus>(c.status);
  const v = state.error ? state.values : undefined;
  return (
    // keyed by version and answer: after a refusal the form is rebuilt from what was typed
    <form action={act} className="stack" data-case-edit key={`${c.version}-${state.seq}`}>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="version" value={c.version} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>{t("Où en est le dossier ?")}</legend>
        <ChoiceCards
          name="status"
          value={status}
          onChange={setStatus}
          choices={(Object.keys(CASE_STATUS) as CaseStatus[]).map((s) => ({ value: s, label: t(CASE_STATUS[s]) }))}
          className={choiceGridLook}
          perInput={Object.fromEntries((Object.keys(CASE_STATUS) as CaseStatus[]).map((s) => [s, { "data-case-status-pick": s }]))}
        />
      </fieldset>
      <div className="grid-2">
        <label className="field">
          <span>{t("Type de problème")}</span>
          <select name="kind" defaultValue={v?.kind ?? c.kind}>
            {(Object.keys(CASE_KIND) as CaseKind[]).map((k) => <option key={k} value={k}>{t(CASE_KIND[k])}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t("Coût pour l'atelier (MAD)")}</span>
          <input name="cost" inputMode="decimal" defaultValue={v?.cost ?? (c.cost_c ? toInput(c.cost_c) : "")} placeholder="0" data-case-cost />
          <small className="meta">{t("Pièces, déplacement, verre refait…")}</small>
        </label>
      </div>
      <label className="field">
        <span>{t("Le problème")}</span>
        <textarea name="description" rows={3} maxLength={2000} defaultValue={v?.description ?? c.description} required />
      </label>
      <label className="field">
        <span>{t("Ce qui a été fait")} {status !== "resolved" && <small>{t("(facultatif tant que le dossier n'est pas réglé)")}</small>}</span>
        <textarea name="resolution" rows={3} maxLength={2000} defaultValue={v?.resolution ?? c.resolution ?? ""} required={status === "resolved"} data-case-resolution
          placeholder={t("Ex. : bande LED changée sur place le 12/03, sous garantie.")} />
      </label>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      {state.ok && <Alert kind="ok">{t(state.ok)}</Alert>}
      <div><button className="btn btn-quiet" disabled={busy} data-case-save>{busy ? t("Enregistrement…") : t("Enregistrer")}</button></div>
    </form>
  );
}

/** photos of the damage: shrunk on the phone, sent straight to private storage */
export function CasePhotoAdd({ caseId, full }: { caseId: string; full: boolean }) {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function send(file: File) {
    setBusy(true); setError(undefined);
    try {
      const blob = await shrink(file).catch(() => null);
      if (!blob) return setError(t("Cette image n'a pas pu être lue. Prenez la photo en JPEG ou PNG."));
      const s = await startCasePhoto(caseId);
      if (s.error || !s.url || !s.path) return setError(t(s.error ?? "La photo n'a pas été envoyée. Réessayez."));
      let up = false;
      for (let i = 0; i < 3 && !up; i++) {
        up = await fetch(s.url, { method: "PUT", body: blob, headers: { "content-type": "image/jpeg" } }).then((r) => r.ok, () => false);
      }
      if (!up) return setError(t("La photo n'est pas partie : la connexion a coupé. Réessayez."));
      const r = await saveCasePhoto(caseId, s.path);
      if (r.error) return setError(t(r.error));

      router.refresh();
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  if (full) return <p className="meta">{t("12 photos : c'est le maximum pour un dossier.")}</p>;
  return (
    <div className="stack-s">
      <label className={busy ? "btn btn-quiet is-busy" : "btn btn-quiet"} aria-disabled={busy || undefined} data-case-photo>
        <Camera aria-hidden="true" strokeWidth={1.75} />{busy ? t("Envoi…") : t("Ajouter une photo")}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" capture="environment" className="sr-only" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} data-case-photo-input />
      </label>
      {error && <Alert kind="bad">{t(error)}</Alert>}
    </div>
  );
}

"use client";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { Eye, EyeOff, RotateCcw } from "lucide-react";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/session";
import { Alert } from "../../Alert";
import { decideReview } from "./actions";

/** what the manager can do with one review: publish it (if the client agreed), hide it, reopen it, correct a typo, answer it */
export function ReviewActions({ id, version, status, publish, reply, text }: { id: string; version: number; status: string; publish: boolean; reply: string | null; text: string | null }) {
  const t = useT();
  const [state, act, busy] = useActionState<FormState, FormData>(decideReview, {});
  return (
    <div className="stack review-actions">
      <form action={act} className="row">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        {status !== "approved" && publish && (
          <button className="btn btn-small" name="do" value="approve" disabled={busy} data-review-approve>
            <Eye aria-hidden="true" strokeWidth={1.75} />{t("Publier sur le site")}
          </button>
        )}
        {status !== "approved" && !publish && status === "new" && (
          <button className="btn btn-small" name="do" value="approve" disabled={busy} data-review-approve>
            <Eye aria-hidden="true" strokeWidth={1.75} />{t("Marquer comme lu")}
          </button>
        )}
        {status !== "hidden" && (
          <button className="btn btn-quiet btn-small" name="do" value="hide" disabled={busy} data-review-hide>
            <EyeOff aria-hidden="true" strokeWidth={1.75} />{t("Masquer")}
          </button>
        )}
        {status !== "new" && (
          <button className="btn btn-quiet btn-small" name="do" value="reopen" disabled={busy} data-review-reopen>
            <RotateCcw aria-hidden="true" strokeWidth={1.75} />{t("Remettre à lire")}
          </button>
        )}
      </form>
      {text && (
        <details className="review-edit" data-review-edit>
          <summary className="link">{t("Corriger une faute de frappe")}</summary>
          <form onReset={keepTyped} action={act} className="stack">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="version" value={version} />
            <input type="hidden" name="do" value="edit" />
            <label className="field">
              <span>{t("Le texte de l'avis. Les mots du client restent gardés dans l'historique.")}</span>
              <textarea key={text} name="text" maxLength={1500} rows={4} required defaultValue={text} data-review-text />
            </label>
            <div><button className="btn btn-quiet btn-small" disabled={busy} data-review-text-save>{busy ? t("Enregistrement…") : t("Enregistrer la correction")}</button></div>
          </form>
        </details>
      )}
      <form onReset={keepTyped} action={act} className="stack">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="do" value="reply" />
        <label className="field">
          <span>{t("Réponse de l'atelier")}{publish ? t(", visible sur le site avec l'avis") : t(", visible par le client sur sa page")}</span>
          <textarea key={reply} name="reply" maxLength={1500} rows={3} defaultValue={reply ?? ""} data-review-reply />
        </label>
        <div><button className="btn btn-quiet btn-small" disabled={busy} data-review-reply-save>{busy ? t("Enregistrement…") : t("Enregistrer la réponse")}</button></div>
      </form>
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
    </div>
  );
}

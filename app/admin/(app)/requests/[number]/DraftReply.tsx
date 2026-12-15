"use client";
import { useT } from "@/app/admin/Providers";
import { fr } from "@/lib/admin/i18n/core";
import { Copy, Mail, MessageCircle, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "../../../Alert";
import { logReply } from "../actions";
import { draftReply } from "../draftActions";

/**
 * "Proposer une réponse": a draft the team edits, then sends with one tap. The rest of the
 * page stays usable while the AI writes (a few seconds); nothing is sent without a tap.
 */
export function DraftReply({ id, wa, email, subject, ai }: { id: string; wa: string | null; email: string | null; subject: string; ai: boolean }) {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [busy, start] = useTransition();
  const [, run] = useTransition();

  const ask = () => start(async () => {
    setError(undefined); setNote(undefined); setCopied(false);
    const r = await draftReply(id).catch(() => ({ error: fr("Le serveur ne répond pas. Réessayez.") }));
    if ("error" in r) return setError(r.error);
    setText(r.text);
    setNote(r.note ?? (r.ai ? fr("Brouillon écrit par l’IA : relisez et corrigez avant d’envoyer.") : undefined)
);
  });
  const log = (kind: "whatsapp" | "email") => run(async () => { const r = await logReply(id, kind); if (r.error) setError(r.error); });

  const body = text?.trim() ?? "";
  return (
    <div className="stack-s" data-draft>
      <div>
        <button type="button" className="btn btn-quiet btn-small" onClick={ask} disabled={busy} data-draft-ask>
          <Sparkles aria-hidden="true" strokeWidth={1.75} />{busy ? t("Rédaction…") : text === null ? (ai ? t("Proposer une réponse") : t("Préparer une réponse")) : t("Autre proposition")}
        </button>
      </div>
      {error && <Alert kind="bad">{error}</Alert>}
      {text !== null && (
        <div className="panel stack-s">
          <label className="field"><span>{t("Brouillon")}</span>
            <textarea rows={Math.min(12, Math.max(5, body.split("\n").length + 2))} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} data-draft-text />
          </label>
          {note && <p className="help" data-draft-note>{t(note)}</p>
}
          <div className="reply-bar">
            {wa && body && (
              <a className="btn btn-wa btn-small" href={`https://wa.me/${wa}?text=${encodeURIComponent(body)}`} target="_blank" rel="noopener" onClick={() => log("whatsapp")} data-draft-wa data-agent-confirm>
                <MessageCircle aria-hidden="true" strokeWidth={1.75} />{t("Envoyer sur WhatsApp")}
              </a>
            )}
            {email && body && (
              <a className="btn btn-quiet btn-small" href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`} onClick={() => log("email")} data-draft-mail data-agent-confirm>
                <Mail aria-hidden="true" strokeWidth={1.75} />{t("Par e-mail")}
              </a>
            )}
            <button type="button" className="btn btn-quiet btn-small" disabled={!body} data-draft-copy onClick={async () => { await navigator.clipboard.writeText(body).catch(() => {}); setCopied(true); }}>
              <Copy aria-hidden="true" strokeWidth={1.75} />{copied ? t("Copié") : t("Copier")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";
import { useT } from "@/app/admin/Providers";
import { Check, Copy, Mail, MessageCircle, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { formatMAD } from "@/lib/money";
import { Alert } from "../../../Alert";
import { type ActState, acceptQuote, declineQuote, markSent, reviseQuote } from "../actions";
import { EmailQuoteForm, type SendInfo } from "./QuoteEditor";

const start: ActState = { seq: 0 };

/** a sent quote: the client's answer, a new version, or sending it again */
export function SentActions({ id, version, total, deposit, send }: { id: string; version: number; total: number; deposit: number; send: SendInfo }) {
  const t = useT();
  const [open, setOpen] = useState<"accept" | "decline" | "email" | null>(null);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  const again = (channel: "whatsapp" | "email") => run(async () => setError((await markSent(id, version, channel)).error));
  const mailto = send.email ? `mailto:${send.email}?subject=${encodeURIComponent(send.subject)}&body=${encodeURIComponent(send.body)}` : null;

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="h-answer">
        <h2 id="h-answer">{t("Réponse du client")}</h2>
        <div className="row">
          <button type="button" className="btn" data-accept aria-expanded={open === "accept"} onClick={() => setOpen(open === "accept" ? null : "accept")}>
            <Check aria-hidden="true" strokeWidth={1.75} />{t("Le client accepte")}
          </button>
          <button type="button" className="btn btn-quiet" data-decline aria-expanded={open === "decline"} onClick={() => setOpen(open === "decline" ? null : "decline")}>
            <X aria-hidden="true" strokeWidth={1.75} />{t("Le client refuse")}
          </button>
        </div>
        {open === "accept" && <AcceptForm id={id} version={version} total={total} deposit={deposit} onCancel={() => setOpen(null)} />}
        {open === "decline" && <DeclineForm id={id} onCancel={() => setOpen(null)} />}
      </section>

      <section className="card stack" aria-labelledby="h-again">
        <h2 id="h-again">{t("Changer ou renvoyer")}</h2>
        <p className="muted">{t("Un devis envoyé ne se modifie plus : une nouvelle version garde celui-ci dans l'historique.")}</p>
        <form action={reviseQuote}>
          <input type="hidden" name="id" value={id} />
          <button className="btn btn-quiet" data-revise><Copy aria-hidden="true" strokeWidth={1.75} />{t("Faire une nouvelle version")}</button>
        </form>
        <div className="reply-bar">
          {send.whatsapp && (
            <a className="btn btn-wa" href={send.whatsapp} target="_blank" rel="noopener" data-resend="whatsapp" onClick={() => again("whatsapp")}>
              <MessageCircle aria-hidden="true" strokeWidth={1.75} />{t("Renvoyer sur WhatsApp")}
            </a>
          )}
          {send.email && send.emailOn && (
            <button type="button" className="btn btn-quiet" aria-expanded={open === "email"} onClick={() => setOpen(open === "email" ? null : "email")}>
              <Mail aria-hidden="true" strokeWidth={1.75} />{t("Renvoyer par e-mail")}
            </button>
          )}
          {send.email && !send.emailOn && mailto && (
            <a className="btn btn-quiet" href={mailto} onClick={() => again("email")}><Mail aria-hidden="true" strokeWidth={1.75} />{t("Renvoyer par e-mail")}</a>
          )}
        </div>
        {error && <Alert kind="bad">{t(error)}</Alert>}

        {open === "email" && <EmailQuoteForm id={id} version={version} to={send.email!} subject={send.subject} body={send.body} onDone={() => setOpen(null)} />}
      </section>
    </div>
  );
}

function AcceptForm({ id, version, total, deposit, onCancel }: { id: string; version: number; total: number; deposit: number; onCancel: () => void }) {
  const t = useT();
  const [state, act, busy] = useActionState(acceptQuote, start);
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => { go.current?.focus(); }, []);
  return (
    <form action={act} className="panel stack" data-accept-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={state.seq} />
      <p>
        {t("Le devis devient une commande au prix de")} <strong>{formatMAD(total)}</strong>
        {deposit > 0 ? <>{t(", avec un acompte de")} <strong>{formatMAD(deposit)}</strong></> : null}{t(". Ce prix ne change plus ensuite, sauf par le gérant.")}
      </p>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      <div className="row">
        <button ref={go} className="btn" disabled={busy}>{busy ? t("Création…") : t("Créer la commande")}</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

function DeclineForm({ id, onCancel }: { id: string; onCancel: () => void }) {
  const t = useT();
  const [state, act, busy] = useActionState(declineQuote, start);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current?.focus(); }, []);
  return (
    <form action={act} className="panel stack" data-decline-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>{t("Pourquoi ?")} <small>{t("(facultatif, pour l'équipe)")}</small></span>
        <textarea ref={field} name="reason" rows={2} maxLength={500} placeholder={t("Trop cher, délai trop long, a choisi ailleurs…")} />
      </label>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      <div className="row">
        <button className="btn btn-quiet" disabled={busy}>{busy ? t("Enregistrement…") : t("Classer refusé")}</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

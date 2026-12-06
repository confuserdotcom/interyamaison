"use client";
import { CalendarCheck, FileText, Flag, Mail, MessageCircle, Phone, PhoneIncoming } from "lucide-react";
import { type ReactNode, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import { OUTCOME, STATUS, STATUSES, type Outcome } from "@/lib/requests/labels";
import { Alert } from "../../../Alert";
import { newQuote } from "../../quotes/actions";
import { type ActState, addNote, logCall, logReply, sendEmail, setStatus } from "../actions";

const start: ActState = { seq: 0 };

/**
 * The top of a request (CON-66): who, the stage, and the ONE next step. The primary is the
 * client's favourite way to be answered (WhatsApp, else a call, else an e-mail); every other
 * way, the quote, the visit and the status sit in the "…" menu. Every reply goes into the
 * history, and the database moves a new request to "Attend le client" on the first one.
 */
export function RequestHeader({ id, title, subtitle, status, whatsapp, tel, email, emailOn, subject, body, callBack, replyState, canQuote }: {
  id: string; title: string; subtitle: ReactNode; status: ReactNode;
  whatsapp: string | null; tel: string | null; email: string | null; emailOn: boolean; subject: string; body: string;
  /** where the call-back field starts: tomorrow at 10:00, Oujda time */
  callBack: string;
  /** "Sans réponse depuis 2 h" or "Première réponse…", shown under the header */
  replyState: ReactNode;
  /** no open quote and no order yet: "Faire un devis" is offered */
  canQuote: boolean;
}) {
  const [open, setOpen] = useState<"call" | "email" | null>(null);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  // the tap opens WhatsApp (or the mail app) at once, so the phone never blocks it; the log follows
  const log = (kind: "whatsapp" | "email") => run(async () => setError((await logReply(id, kind)).error));
  // newQuote opens the new quote itself (a redirect)
  const quote = () => run(async () => { const f = new FormData(); f.set("request", id); await newQuote(f); });
  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null;

  const icon = (I: typeof Phone) => <I aria-hidden="true" strokeWidth={1.75} />;
  const kind = whatsapp ? "whatsapp" : tel ? "call" : email && (emailOn || mailto) ? "email" : null;
  const primary =
    kind === "whatsapp" ? (
      <a className="btn btn-wa" href={whatsapp!} target="_blank" rel="noopener" data-reply="whatsapp" data-agent-confirm onClick={() => log("whatsapp")}>
        {icon(MessageCircle)}Répondre sur WhatsApp
      </a>
    ) : kind === "call" ? (
      <a className="btn" href={tel!} data-reply="call" onClick={() => setOpen("call")}>{icon(Phone)}Appeler</a>
    ) : kind === "email" ? (
      emailOn
        ? <button type="button" className="btn" data-reply="email" aria-expanded={open === "email"} onClick={() => setOpen(open === "email" ? null : "email")}>{icon(Mail)}Écrire un e-mail</button>
        : <a className="btn" href={mailto!} data-reply="email" data-agent-confirm onClick={() => log("email")}>{icon(Mail)}Écrire un e-mail</a>
    ) : null;

  // everything else, in the order the team reaches for it
  const items: ActionMenuItem[] = [];
  if (tel && kind !== "call") items.push({ id: "call", label: "Appeler", icon: icon(Phone), href: tel, onClick: () => setOpen("call") });
  if (email && kind !== "email") {
    if (emailOn) items.push({ id: "email", label: "Écrire un e-mail", icon: icon(Mail), onClick: () => setOpen("email") });
    else if (mailto) items.push({ id: "email", label: "Écrire un e-mail", icon: icon(Mail), href: mailto, onClick: () => log("email") });
  }
  if (tel) items.push({ id: "log-call", label: "Noter un appel déjà passé", icon: icon(PhoneIncoming), onClick: () => setOpen("call") });
  if (items.length) items.push({ type: "divider" });
  if (canQuote) items.push({ id: "quote", label: "Faire un devis", icon: icon(FileText), onClick: quote });
  items.push({ id: "visit", label: "Prendre rendez-vous", icon: icon(CalendarCheck), href: "#visite" });
  items.push({ id: "status", label: "Changer le statut ou la personne", icon: icon(Flag), href: "#suivi" });

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Demandes", href: "/admin/requests" }]} title={title} subtitle={subtitle} status={status}
        primary={primary} more={<ActionMenu items={items} />} stickyOnPhone={!!primary}
      />
      {/* the same primary at the bottom of a phone screen; the header copy hides there */}
      {primary && <StickyAction>{primary}</StickyAction>}
      <div className="stack reply-state">
        <div className="row">
          {replyState}
          {tel && open !== "call" && (
            <button type="button" className="link-btn link" data-log-call onClick={() => setOpen("call")}>Noter un appel déjà passé</button>
          )}
        </div>
        {!kind && <p className="muted">Ce client n&apos;a laissé ni téléphone ni e-mail.</p>}
        {error && <Alert kind="bad">{error}</Alert>}
        {open === "call" && <CallForm id={id} callBack={callBack} onDone={() => setOpen(null)} />}
        {open === "email" && <EmailForm id={id} to={email!} subject={subject} body={body} onDone={() => setOpen(null)} />}
      </div>
    </>
  );
}

function CallForm({ id, callBack, onDone }: { id: string; callBack: string; onDone: () => void }) {
  const [state, act, busy] = useActionState(logCall, start);
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  return (
    <form action={act} className="panel stack" data-call-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>Comment s&apos;est passé l&apos;appel ?</legend>
        <div className="choices">
          {(Object.keys(OUTCOME) as Outcome[]).map((o, i) => (
            <label key={o} className="choice">
              <input ref={i === 0 ? first : undefined} type="radio" name="outcome" value={o} checked={outcome === o} onChange={() => setOutcome(o)} />
              <span>{OUTCOME[o]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {outcome === "call_back" && (
        <label className="field">
          <span>Rappeler le</span>
          <input type="datetime-local" name="remind_at" defaultValue={callBack} required />
        </label>
      )}
      <label className="field">
        <span>Note <small>(facultatif)</small></span>
        <textarea name="note" rows={3} maxLength={4000} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy || !outcome} data-agent-confirm>{busy ? "Enregistrement…" : "Noter l'appel"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

function EmailForm({ id, to, subject, body, onDone }: { id: string; to: string; subject: string; body: string; onDone: () => void }) {
  const [state, act, busy] = useActionState(sendEmail, start);
  const text = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // the cursor waits on the empty line between the greeting and the signature
    const t = text.current;
    if (!t) return;
    const at = t.value.indexOf("\n\n") + 2;
    t.focus();
    t.setSelectionRange(at, at);
  }, []);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  return (
    <form action={act} className="panel stack" data-email-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <p className="meta">À : {to}</p>
      <label className="field">
        <span>Objet</span>
        <input name="subject" defaultValue={subject} maxLength={200} required />
      </label>
      <label className="field">
        <span>Message</span>
        <textarea ref={text} name="body" rows={8} defaultValue={body} maxLength={8000} required />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} data-agent-confirm>{busy ? "Envoi…" : "Envoyer l'e-mail"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

export function NoteForm({ id }: { id: string }) {
  const [state, act, busy] = useActionState(addNote, start);
  return (
    // a new key after each saved note gives an empty field again
    <form key={state.ok ? state.seq : "note"} action={act} className="stack-s note-form" data-note-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>Note interne</span>
        <textarea name="body" rows={2} maxLength={4000} placeholder="Visible par l'équipe seulement" />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-quiet btn-small" disabled={busy} data-agent-confirm>{busy ? "Ajout…" : "Ajouter la note"}</button>
        {state.ok && <span className="msg-ok" role="status">{state.ok}</span>}
      </div>
    </form>
  );
}

export function StatusForm({ id, status, assigned, me, team }: {
  id: string; status: string; assigned: string; me: string; team: { id: string; name: string }[];
}) {
  const [state, act, busy] = useActionState(setStatus, start);
  return (
    // the page's new values replace the form after every save, including someone else's change
    <form key={`${status}|${assigned}|${state.seq}`} action={act} className="stack" data-status-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <input type="hidden" name="was_status" value={status} />
      <input type="hidden" name="was_assigned" value={assigned} />
      <label className="field">
        <span>Statut</span>
        <select name="status" defaultValue={status}>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Qui s&apos;en occupe</span>
        <select name="assigned_to" defaultValue={assigned}>
          <option value="">Personne</option>
          {team.map((p) => <option key={p.id} value={p.id}>{p.id === me ? `${p.name} (moi)` : p.name}</option>)}
        </select>
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-quiet" disabled={busy} data-agent-confirm>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {state.ok && <span className="msg-ok" role="status">{state.ok}</span>}
      </div>
    </form>
  );
}

"use client";
import { useT } from "@/app/admin/Providers";
import { backToForm, keepTyped } from "@/lib/admin/forms";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { CalendarCheck, FileText, Mail, Phone, PhoneIncoming } from "lucide-react";
import { type ReactNode, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { type ActionMenuItem, ChoiceCards, InlineSelect, RecordLayout, type RecordAction, WhatsAppIcon, choiceGridLook, usePane } from "@/components/admin/ui";
import { OUTCOME, STATUS, STATUSES, type Outcome, type Status } from "@/lib/requests/labels";
import { Alert } from "../../../Alert";
import { newQuote } from "../../quotes/actions";
import { type ActState, addNote, logCall, logReply, saveRequestField, sendEmail } from "../actions";

const start: ActState = { seq: 0 };
const TONE: Record<Status, BadgeVariant> = { new: "info", waiting: "neutral", quoted: "warning", won: "success", lost: "error", spam: "error" };

/**
 * A request on the record page (spec D4, CON-183; CON-66 before it): who, the stage, and the ONE
 * next step. The primary is the client's favourite way to be answered (WhatsApp, else a call, else
 * an e-mail). The other ways to write sit in "Envoyer ▾", the rest in "…". Status and the person in
 * charge sit in the facts and save themselves. Every reply goes into the history, and the
 * database moves a new request to "Attend le client" on the first one.
 */
export function RequestRecord({ id, title, status, assigned, me, team, whatsapp, tel, email, emailOn, subject, body, callBack, replyState, canQuote, facts, children }: {
  id: string; title: string; status: Status; assigned: string; me: string; team: { id: string; name: string }[];
  whatsapp: string | null; tel: string | null; email: string | null; emailOn: boolean; subject: string; body: string;
  /** where the call-back field starts: tomorrow at 10:00, Oujda time */
  callBack: string;
  /** "Sans réponse depuis 2 h" or "Première réponse…", shown under the title */
  replyState: ReactNode;
  /** no open quote and no order yet: "Faire un devis" is offered */
  canQuote: boolean;
  /** the client, the follow-up date, other requests: read-only facts after status and owner */
  facts: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const pane = usePane();
  const [open, setOpen] = useState<"call" | "email" | null>(null);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  // the tap opens WhatsApp (or the mail app) at once, so the phone never blocks it; the log follows
  const log = (kind: "whatsapp" | "email") => run(async () => {
    const r = await logReply(id, kind);
    setError(r.error);
    // beside the Boîte, an answered request gives its place to the next one (spec D9)
    if (!r.error) pane?.advance(t("Réponse notée"));
  });
  // newQuote opens the new quote itself (a redirect)
  const quote = () => run(async () => { const f = new FormData(); f.set("request", id); await newQuote(f); });
  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null;

  const icon = (I: typeof Phone) => <I aria-hidden="true" strokeWidth={1.75} />;
  const kind = whatsapp ? "whatsapp" : tel ? "call" : email && (emailOn || mailto) ? "email" : null;
  const writeEmail: RecordAction | null = !email ? null
    : emailOn ? { label: t("Écrire un e-mail"), icon: icon(Mail), onSelect: () => (open === "email" ? backToForm("[data-email-form]") : setOpen("email")), data: { reply: "email" } }
    : mailto ? { label: t("Écrire un e-mail"), icon: icon(Mail), href: mailto, external: true, onSelect: () => log("email"), data: { reply: "email", "agent-confirm": "" } }
    : null;
  const primary: RecordAction | undefined =
    kind === "whatsapp" ? { label: t("Répondre sur WhatsApp"), icon: <WhatsAppIcon />, href: whatsapp!, external: true, onSelect: () => log("whatsapp"), data: { reply: "whatsapp", "agent-confirm": "" } }
    : kind === "call" ? { label: t("Appeler"), icon: icon(Phone), href: tel!, external: true, onSelect: () => setOpen("call"), data: { reply: "call" } }
    : kind === "email" ? writeEmail ?? undefined
    : undefined;

  // the other ways of writing to the client, in "Envoyer ▾"
  const send: ActionMenuItem[] = [];
  if (whatsapp && kind !== "whatsapp") send.push({ id: "whatsapp", label: t("WhatsApp"), icon: <WhatsAppIcon />, href: whatsapp, target: "_blank", rel: "noopener", onClick: () => log("whatsapp") });
  if (writeEmail && kind !== "email") send.push(writeEmail.href ? { id: "email", label: writeEmail.label, icon: icon(Mail), href: writeEmail.href, onClick: () => log("email") } : { id: "email", label: writeEmail.label, icon: icon(Mail), onClick: () => setOpen("email") });

  // everything else, in the order the team reaches for it
  const items: ActionMenuItem[] = [];
  if (tel && kind !== "call") items.push({ id: "call", label: t("Appeler"), icon: icon(Phone), href: tel, onClick: () => setOpen("call") });
  if (tel) items.push({ id: "log-call", label: t("Noter un appel déjà passé"), icon: icon(PhoneIncoming), onClick: () => setOpen("call") });
  if (items.length) items.push({ type: "divider" });
  if (canQuote) items.push({ id: "quote", label: t("Faire un devis"), icon: icon(FileText), onClick: quote });
  items.push({ id: "visit", label: t("Prendre rendez-vous"), icon: icon(CalendarCheck), href: "#visite" });

  return (
    <RecordLayout
      back={{ label: t("Boîte de réception"), href: "/admin/requests" }}
      title={title}
      status={<span data-status={status}><Badge label={t(STATUS[status])} variant={TONE[status]} /></span>}
      primary={primary}
      send={send}
      menu={items}
      intro={
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {replyState}
            {tel && open !== "call" && (
              <button type="button" className="link-btn link" data-log-call onClick={() => setOpen("call")}>{t("Noter un appel déjà passé")}</button>
            )}
          </div>
          {!kind && <p className="muted">{t("Ce client n'a laissé ni téléphone ni e-mail.")}</p>}
          {error && <Alert kind="bad">{error}</Alert>}
          {open === "call" && <CallForm id={id} callBack={callBack} onDone={() => setOpen(null)} />}
          {open === "email" && <EmailForm id={id} to={email!} subject={subject} body={body} onDone={() => setOpen(null)} />}
        </>
      }
      facts={
        <>
          <InlineSelect
            label={t("Statut")} value={status}
            options={STATUSES.map((s) => ({ value: s, label: t(STATUS[s]) }))}
            save={(next) => saveRequestField(id, "status", next)}
          />
          <InlineSelect
            label={t("Qui s'en occupe")} value={assigned}
            options={[{ value: "", label: t("Personne") }, ...team.map((p) => ({ value: p.id, label: p.id === me ? t("{name} (moi)", { name: p.name }) : p.name }))]}
            save={(next) => saveRequestField(id, "assigned_to", next)}
          />
          {facts}
        </>
      }
    >
      {children}
    </RecordLayout>
  );
}

function CallForm({ id, callBack, onDone }: { id: string; callBack: string; onDone: () => void }) {
  const t = useT();
  const [state, act, busy] = useActionState(logCall, start);
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  return (
    <form onReset={keepTyped} action={act} className="panel stack" data-call-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>{t("Comment s'est passé l'appel ?")}</legend>
        <ChoiceCards
          name="outcome"
          value={outcome}
          onChange={(o) => setOutcome(o as Outcome)}
          choices={(Object.keys(OUTCOME) as Outcome[]).map((o) => ({ value: o, label: t(OUTCOME[o]) }))}
          className={choiceGridLook}
          firstRef={first}
        />
      </fieldset>
      {outcome === "call_back" && (
        <label className="field">
          <span>{t("Rappeler le")}</span>
          <input type="datetime-local" name="remind_at" defaultValue={callBack} required />
        </label>
      )}
      <label className="field">
        <span>{t("Note")} <small>{t("(facultatif)")}</small></span>
        <textarea name="note" rows={3} maxLength={4000} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy || !outcome} data-agent-confirm>{busy ? t("Enregistrement…") : t("Noter l'appel")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

function EmailForm({ id, to, subject, body, onDone }: { id: string; to: string; subject: string; body: string; onDone: () => void }) {
  const t = useT();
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
    <form onReset={keepTyped} action={act} className="panel stack" data-email-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <p className="meta">{t("À : {to}", { to })}</p>

      <label className="field">
        <span>{t("Objet")}</span>
        <input name="subject" defaultValue={subject} maxLength={200} required />
      </label>
      <label className="field">
        <span>{t("Message")}</span>
        <textarea ref={text} name="body" rows={8} defaultValue={body} maxLength={8000} required />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} data-agent-confirm>{busy ? t("Envoi…") : t("Envoyer l'e-mail")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

export function NoteForm({ id }: { id: string }) {
  const t = useT();
  const [state, act, busy] = useActionState(addNote, start);
  return (
    // a new key after each saved note gives an empty field again
    <form key={state.ok ? state.seq : "note"} onReset={keepTyped} action={act} className="stack-s note-form" data-note-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>{t("Note interne")}</span>
        <textarea name="body" rows={2} maxLength={4000} placeholder={t("Visible par l'équipe seulement")} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-quiet btn-small" disabled={busy} data-agent-confirm>{busy ? t("Ajout…") : t("Ajouter la note")}</button>
        {state.ok && <span className="msg-ok" role="status">{state.ok}</span>}
      </div>
    </form>
  );
}

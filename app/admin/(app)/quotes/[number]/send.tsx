"use client";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { Download, FileText, Mail, Send, Share2 } from "lucide-react";
import { type ReactNode, useActionState, useCallback, useEffect, useState, useTransition } from "react";
import { type ActionMenuItem, ConfirmDialog, type RecordAction, WhatsAppIcon } from "@/components/admin/ui";
import { formatPhone } from "@/lib/admin/phone";
import { formatMAD } from "@/lib/money";
import type { Channel } from "@/lib/quotes/labels";
import { Alert } from "../../../Alert";
import { type ActState, emailQuote, markSent } from "../actions";
import { sharePdf, useCanSharePdf } from "../PdfButtons";

export type SendInfo = {
  /** wa.me link with the saved quote written in, or null without a phone */
  whatsapp: string | null;
  phone: string | null;
  email: string | null;
  emailOn: boolean;
  subject: string;
  body: string;
  /** why it can't be sent yet (empty, expired), or null */
  blocked: string | null;
  /** the saved quote as a PDF */
  pdf: { href: string; name: string };
};

const start: ActState = { seq: 0 };
const icon = (I: typeof Mail) => <I aria-hidden="true" strokeWidth={1.75} />;

/**
 * The button that sent the quote leaves the page once it is sent, and the keyboard would start again
 * from the top: it goes on from the record's title. Only if nothing else has the focus by then.
 */
function focusRecord(tries = 20) {
  window.setTimeout(() => {
    if (document.activeElement === document.body) document.querySelector<HTMLElement>("[data-record-title]")?.focus({ preventScroll: true });
    else if (tries > 0) focusRecord(tries - 1);
  }, 100);
}

/**
 * Sending a quote, on the record page (spec D8, D10). A draft's first send asks: it shows the
 * server's total and who gets it, because a sent quote no longer changes. Sending the same quote
 * again does not ask. `first` is the client's usual way (WhatsApp, else e-mail, else by hand).
 */
export function useSendQuote({ id, number, version, send, total, unpriced, draft, off }: {
  id: string; number: string; version: number; send: SendInfo; total: number; unpriced: string[];
  /** still a draft: the first send locks it */
  draft: boolean;
  /** why nothing can go out now, or null */
  off: string | null;
}): { first: RecordAction; items: ActionMenuItem[]; pdf: ActionMenuItem[]; panel: ReactNode } {
  const t = useT();
  const [ask, setAsk] = useState<Channel | null>(null);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  const canShare = useCanSharePdf();
  const done = useCallback(() => { setWriting(false); focusRecord(); }, []);
  const mark = async (channel: Channel) => {
    const { error: refused } = await markSent(id, version, channel);
    setError(refused);
    if (!refused) focusRecord();
  };
  const mailto = send.email ? `mailto:${send.email}?subject=${encodeURIComponent(send.subject)}&body=${encodeURIComponent(send.body)}` : null;

  // the app opens inside the tap itself, or the browser blocks it; the note follows
  const go = (channel: Channel) => {
    if (channel === "whatsapp" && send.whatsapp) window.open(send.whatsapp, "_blank", "noopener");
    if (channel === "email" && mailto) window.location.assign(mailto);
    return mark(channel);
  };
  const pick = (channel: Channel) => {
    if (off) return;
    // our own e-mail has its form, which shows everything before it leaves: no second question
    if (channel === "email" && send.emailOn) setWriting(true);
    else if (draft) setAsk(channel);
    else run(() => go(channel));
  };

  const ways: { channel: Channel; label: string; first: string; icon: ReactNode }[] = [];
  if (send.whatsapp) ways.push({ channel: "whatsapp", label: draft ? "WhatsApp" : t("Renvoyer sur WhatsApp"), first: t("Envoyer sur WhatsApp"), icon: <WhatsAppIcon /> });
  if (send.email) ways.push({ channel: "email", label: draft ? "E-mail" : t("Renvoyer par e-mail"), first: t("Envoyer par e-mail"), icon: icon(Mail) });
  if (draft) ways.push({ channel: "other", label: t("Remis autrement"), first: t("Marquer remis au client"), icon: icon(Send) });
  const [top, ...rest] = ways.length ? ways : [{ channel: "other" as Channel, label: "", first: "", icon: null }];

  const share = () => run(async () => {
    try {
      if ((await sharePdf(send.pdf.href, send.pdf.name)) && draft && !off) await mark("other");
    } catch {
      setError(t("Le PDF n'a pas pu être partagé. Réessayez, ou téléchargez-le."));
    }
  });
  const pdf: ActionMenuItem[] = [
    { id: "pdf", label: t("Voir le PDF"), icon: icon(FileText), href: send.pdf.href, target: "_blank", rel: "noopener" },
    { id: "pdf-save", label: t("Télécharger le PDF"), icon: icon(Download), href: `${send.pdf.href}?telecharger` },
    ...(canShare ? [{ id: "pdf-share", label: t("Partager le PDF"), icon: icon(Share2), onClick: share }] : []),
  ];
  const to = ask === "whatsapp" ? (send.phone ? formatPhone(send.phone) : "") : ask === "email" ? send.email ?? "" : "";

  return {
    first: { label: top.first, icon: top.icon, disabled: !!off, onSelect: () => pick(top.channel), data: { send: top.channel } },
    items: (draft ? rest : ways).map((w) => ({ id: w.channel, label: w.label, icon: w.icon, isDisabled: !!off, onClick: () => pick(w.channel) })),
    pdf,
    panel: (
      <>
        {error && <Alert kind="bad">{error}</Alert>}
        {writing && <EmailQuoteForm id={id} version={version} to={send.email!} subject={send.subject} body={send.body} total={total} onDone={done} />}
        <ConfirmDialog
          open={ask !== null}
          onOpenChange={(open) => !open && setAsk(null)}
          title={ask === "other" ? t("Marquer le devis {n} comme remis ?", { n: number }) : t("Envoyer le devis {n} ?", { n: number })}
          description={t("Une fois envoyé, il ne se modifie plus : il faudra en faire une nouvelle version.")}
          confirmLabel={ask === "other" ? t("Marquer remis") : t("Envoyer")}
          confirmProps={{ "data-send-confirm": "" }}
          onConfirm={() => (ask ? go(ask) : undefined)}
        >
          <dl className="facts facts-side">
            <div><dt>{t("Total")}</dt><dd data-send-total={total}><strong>{formatMAD(total)}</strong></dd></div>
            {to && <div><dt>{ask === "whatsapp" ? "WhatsApp" : "E-mail"}</dt><dd>{to}</dd></div>}
          </dl>
          {unpriced.length > 0 && <p className="text-sm" data-send-unpriced>{t("Sans prix, donc offert : {names}.", { names: unpriced.join(", ") })}</p>}
        </ConfirmDialog>
      </>
    ),
  };
}

function EmailQuoteForm({ id, version, to, subject, body, total, onDone }: { id: string; version: number; to: string; subject: string; body: string; total: number; onDone: () => void }) {
  const t = useT();
  const [state, act, busy] = useActionState(emailQuote, start);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  return (
    <form onReset={keepTyped} action={act} className="panel stack" data-email-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={state.seq} />
      <p className="meta">{t("À : {to}", { to })} · {t("Total {amount}", { amount: formatMAD(total) })}</p>
      <label className="field">
        <span>{t("Objet")}</span>
        <input name="subject" defaultValue={subject} maxLength={200} required />
      </label>
      <label className="field">
        <span>{t("Message")}</span>
        <textarea name="body" rows={12} defaultValue={body} maxLength={8000} required />
      </label>
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? t("Envoi…") : t("Envoyer l'e-mail")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

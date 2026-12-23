"use client";
import { useT } from "@/app/admin/Providers";
import { backToForm, keepTyped } from "@/lib/admin/forms";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";
import { Check, Copy, Link2, PackageCheck, X } from "lucide-react";
import { type ReactNode, useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { type ActionMenuItem, RecordLayout, type RecordAction } from "@/components/admin/ui";
import { formatMAD } from "@/lib/money";
import { QUOTE_STATUS, type QuoteStatus } from "@/lib/quotes/labels";
import { Alert } from "../../../Alert";
import { ClientLink } from "../../ClientLink";
import { type ActState, acceptQuote, declineQuote, reviseQuote } from "../actions";
import { type SendInfo, useSendQuote } from "./send";

const start: ActState = { seq: 0 };
const TONE: Record<QuoteStatus, BadgeVariant> = { draft: "neutral", sent: "info", accepted: "success", declined: "error", superseded: "neutral" };
const icon = (I: typeof Check) => <I aria-hidden="true" strokeWidth={1.75} />;

/**
 * A quote that went out, on the record page (CON-184). It no longer changes: the one next step is
 * the client's answer, then the order it became; refused, it is a new version. Sending it again is
 * in "Envoyer ▾", the PDF and the rest in "…".
 */
export function SentQuoteRecord({ id, number, version, status, expired, total, deposit, send, order, newer, link, manager, back, title, intro, facts, children }: {
  id: string; number: string; version: number; status: Exclude<QuoteStatus, "draft">; expired: boolean; total: number; deposit: number; send: SendInfo;
  order: string | null;
  /** it already has a newer version: no second one */
  newer: boolean;
  link: { id: string; url: string; expires_at: string | null; expired: boolean } | null;
  manager: boolean;
  back: { label: string; href: string }; title: string; intro: ReactNode; facts: ReactNode; children: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState<"accept" | "decline" | "link" | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const [revising, run] = useTransition();
  // reviseQuote opens the new version itself (a redirect)
  const revise = () => run(async () => { const f = new FormData(); f.set("id", id); await reviseQuote(f); });
  const out = useSendQuote({ id, number, version, send, total, unpriced: [], draft: false, off: null });

  const again: RecordAction = { label: t("Faire une nouvelle version"), icon: icon(Copy), busy: revising, onSelect: revise, data: { revise: "" } };
  const primary: RecordAction | undefined =
    status === "sent" ? { label: t("Le client accepte"), icon: icon(Check), onSelect: () => (open === "accept" ? backToForm("[data-accept-form]") : setOpen("accept")), data: { accept: "" } }
    : status === "accepted" && order ? { label: t("Voir la commande"), icon: icon(PackageCheck), href: `/admin/orders/${order}`, data: { order: "" } }
    : status === "declined" && !newer ? again
    : undefined;
  const items: ActionMenuItem[] = [];
  if (status === "sent") {
    items.push({ id: "decline", label: t("Le client refuse"), icon: icon(X), onClick: () => setOpen("decline") });
    items.push({ id: "revise", label: again.label, icon: icon(Copy), onClick: revise });
  }
  if (link) items.push({ id: "link", label: t("Lien de suivi du client"), icon: icon(Link2), onClick: () => setOpen("link") });
  if (items.length) items.push({ type: "divider" });
  items.push(...out.pdf);

  return (
    <RecordLayout
      back={back} title={title}
      status={
        <span className="flex flex-wrap items-center gap-2">
          <span data-quote-status={status}><Badge label={t(QUOTE_STATUS[status])} variant={TONE[status]} /></span>
          {status === "sent" && expired && <Badge label={t("Validité passée")} variant="error" />}
        </span>
      }
      primary={primary} send={status === "sent" ? out.items : []} menu={items}
      intro={
        <>
          {intro}
          {open === "accept" && <AcceptForm id={id} version={version} total={total} deposit={deposit} onCancel={close} />}
          {open === "decline" && <DeclineForm id={id} onCancel={close} />}
          {open === "link" && link && <ClientLink link={link} path={`/admin/quotes/${number}`} manager={manager} />}
          {out.panel}
        </>
      }
      facts={facts}
    >
      {children}
    </RecordLayout>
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
    <form onReset={keepTyped} action={act} className="panel stack" data-decline-form>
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

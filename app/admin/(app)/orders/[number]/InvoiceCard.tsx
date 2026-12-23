"use client";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { ChoiceCards } from "@/components/admin/ui";
import { formatMAD } from "@/lib/money";
import { Alert } from "../../../Alert";
import { type InvState, cancelInvoice, emailInvoice, issueInvoice } from "../invoiceActions";

export type OrderInvoice = {
  id: string; number: string; kind: "invoice" | "credit"; ttc_c: number; issued_on: string; payment: string | null;
  // an invoice: the credit note that cancelled it; a credit note: the invoice it cancels
  link: string | null; reason: string | null;
};
export type Payable = { id: string; label: string };
export type Buyer = { name: string; address: string; ice: string };

const start: InvState = { seq: 0 };
const day = (d: string) => d.split("-").reverse().join("/");

export function InvoiceCard({ orderId, ready, manager, invoices, payables, whole, buyer, pro, email, lang, atelier }: {
  orderId: string; ready: boolean; manager: boolean; invoices: OrderInvoice[]; payables: Payable[];
  /** the whole order can still be invoiced as one */
  whole: boolean; buyer: Buyer; pro: boolean; email: string | null; lang: string; atelier: string;
}) {
  const t = useT();
  const live = invoices.filter((i) => i.kind === "invoice" && !i.link);
  return (
    <section className="card stack" aria-labelledby="h-invoices" data-invoices>
      <h2 id="h-invoices">{t("Factures")}</h2>
      {!ready ? (
        <p className="alert alert-note" role="status" data-invoicing-off>
          {t("Les mentions légales (ICE, IF, RC, patente) ne sont pas remplies.")}{" "}
          {manager ? <Link className="link" href="/admin/settings/billing">{t("Les remplir")}</Link> : t("Le gérant doit les remplir dans Réglages.")}
        </p>
      ) : (whole || payables.length > 0) && <IssueForm orderId={orderId} whole={whole} payables={payables} buyer={buyer} pro={pro} />}

      {invoices.length > 0 ? (
        <ul className="list">
          {invoices.map((i) => (
            <li key={i.id} data-invoice={i.number}>
              <div className="list-main">
                <span className="who">
                  <strong><FileText aria-hidden="true" strokeWidth={1.75} className="inline-icon" /> {i.kind === "credit" ? t("Avoir") : t("Facture")} {i.number}</strong>
                  <span className="meta">
                    {i.kind === "credit" ? "−" : ""}{t("{amount} TTC, le {date}", { amount: formatMAD(i.ttc_c), date: day(i.issued_on) })}
                    {i.kind === "credit" && i.link ? `. ${t("Annule {number} : {reason}", { number: i.link, reason: i.reason ?? "" })}`
 : ""}
                  </span>
                </span>
                {i.kind === "invoice" && i.link && <span className="pill pill-bad">{t("Annulée par {number}", { number: i.link })}</span>}
              </div>
              <div className="row">
                <a className="btn btn-quiet btn-small" href={`/admin/invoices/${i.number}/pdf`} target="_blank" rel="noopener">{t("Voir le PDF")}</a>
                <a className="btn btn-quiet btn-small" href={`/admin/invoices/${i.number}/pdf?telecharger`}>{t("Télécharger")}</a>
                {email && <EmailInvoice number={i.number} kind={i.kind} email={email} lang={lang} atelier={atelier} />}
                {manager && i.kind === "invoice" && !i.link && <CancelInvoice id={i.id} number={i.number} />}
              </div>
            </li>
          ))}
        </ul>
      ) : ready && <p className="meta">{t("Pas encore de facture pour cette commande.")}</p>}
      {live.length === 0 && invoices.length > 0 && !whole && payables.length === 0 && <p className="meta">{t("Plus rien à facturer.")}</p>}
    </section>
  );
}

function IssueForm({ orderId, whole, payables, buyer, pro }: { orderId: string; whole: boolean; payables: Payable[]; buyer: Buyer; pro: boolean }) {
  const t = useT();
  const [state, act, busy] = useActionState(issueInvoice, start);
  // open from the answer number it was opened at; a later success closes it, the list shows the new invoice
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const open = openedAt !== null && !(state.ok && state.seq > openedAt);
  const setOpen = (on: boolean) => setOpenedAt(on ? state.seq : null);
  if (!open) {
    return (
      <div className="stack-s">
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        <div><button type="button" className="btn btn-small" data-invoice-open onClick={() => setOpen(true)}>{t("Faire une facture")}</button></div>
      </div>
    );
  }
  return (
    <form onReset={keepTyped} action={act} className="panel stack" data-invoice-form>
      <input type="hidden" name="order" value={orderId} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>{t("Ce que la facture couvre")}</legend>
        <ChoiceCards
          name="payment"
          // one is always picked: an invoice sent with none covered the whole order without saying so
          value={whole ? "" : payables[0]?.id}
          choices={[
            ...(whole ? [{ value: "", label: t("Toute la commande") }] : []),
            ...payables.map((p) => ({ value: p.id, label: p.label })),
          ]}
        />
        {whole && <p className="help">{t("Toute la commande : une seule facture, avec ce qui est déjà payé et ce qui reste. Un paiement : une facture pour cet argent reçu.")}</p>}
      </fieldset>
      <label className="field">
        <span>{t("Nom sur la facture")}</span>
        <input name="name" defaultValue={buyer.name} maxLength={160} autoComplete="off" />
      </label>
      <label className="field">
        <span>{t("Adresse")}</span>
        <textarea name="address" rows={2} defaultValue={buyer.address} maxLength={300} />
      </label>
      <label className="field">
        <span>{t("ICE du client")}{pro ? "" : ` ${t("(facultatif)")}`}</span>
        <input name="ice" inputMode="numeric" defaultValue={buyer.ice} autoComplete="off" required={pro} aria-describedby="inv-ice-help" />
        <span className="help" id="inv-ice-help">{pro ? t("Obligatoire pour un professionnel : 15 chiffres.") : t("Seulement si le client le demande : 15 chiffres.")}</span>
      </label>
      <p className="help">{t("Une facture émise ne change plus. Une erreur se corrige par un avoir, puis une nouvelle facture.")}</p>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-small" disabled={busy} data-invoice-issue>{busy ? t("Émission…") : t("Émettre la facture")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

function CancelInvoice({ id, number }: { id: string; number: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(cancelInvoice, start);
  if (!open) return <button type="button" className="link-btn link" data-invoice-cancel onClick={() => setOpen(true)}>{t("Annuler par un avoir")}</button>;
  return (
    <form onReset={keepTyped} action={act} className="panel stack-s" data-cancel-form>
      <input type="hidden" name="invoice" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>{t("Pourquoi annuler {number} ?", { number })}</span>
        <input name="reason" maxLength={500} required autoFocus placeholder={t("Erreur de nom, commande annulée…")} />
      </label>
      <p className="help">{t("Un avoir du même montant est émis. La facture reste dans les comptes, marquée annulée.")}</p>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-danger btn-small" disabled={busy}>{busy ? "…" : t("Émettre l'avoir")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{t("Retour")}</button>
      </div>
    </form>
  );
}

function EmailInvoice({ number, kind, email, lang, atelier }: { number: string; kind: "invoice" | "credit"; email: string; lang: string; atelier: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(emailInvoice, start);
  const en = lang === "en";
  const what = kind === "credit" ? (en ? "credit note" : "l'avoir") : en ? "invoice" : "la facture";
  const subject = en ? `${kind === "credit" ? "Credit note" : "Invoice"} ${number}, ${atelier}` : `${kind === "credit" ? "Avoir" : "Facture"} ${number}, ${atelier}`;
  const body = en
    ? `Hello,\n\nPlease find attached ${what} ${number}.\n\nBest regards,\n${atelier}`
    : `Bonjour,\n\nVous trouverez ci-joint ${what} ${number}.\n\nCordialement,\n${atelier}`;
  if (state.ok) return <span className="meta" role="status">{t(state.ok)}</span>;
  if (!open) return <button type="button" className="btn btn-quiet btn-small" data-invoice-email onClick={() => setOpen(true)}>{t("Envoyer par e-mail")}</button>;
  return (
    <form onReset={keepTyped} action={act} className="panel stack-s" data-email-form>
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="seq" value={state.seq} />
      <p className="meta">{t("À {email}, PDF joint.", { email })}</p>

      <label className="field"><span>{t("Objet")}</span><input name="subject" defaultValue={subject} maxLength={200} /></label>
      <label className="field"><span>{t("Message")}</span><textarea name="body" rows={5} defaultValue={body} maxLength={8000} /></label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-small" disabled={busy}>{busy ? t("Envoi…") : t("Envoyer")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

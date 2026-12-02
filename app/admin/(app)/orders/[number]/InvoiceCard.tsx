"use client";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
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
  const live = invoices.filter((i) => i.kind === "invoice" && !i.link);
  return (
    <section className="card stack" aria-labelledby="h-invoices" data-invoices>
      <h2 id="h-invoices">Factures</h2>
      {!ready ? (
        <p className="alert alert-note" role="status" data-invoicing-off>
          Les mentions légales (ICE, IF, RC, patente) ne sont pas remplies.{" "}
          {manager ? <Link className="link" href="/admin/settings/billing">Les remplir</Link> : "Le gérant doit les remplir dans Réglages."}
        </p>
      ) : (whole || payables.length > 0) && <IssueForm orderId={orderId} whole={whole} payables={payables} buyer={buyer} pro={pro} />}

      {invoices.length > 0 ? (
        <ul className="list">
          {invoices.map((i) => (
            <li key={i.id} data-invoice={i.number}>
              <div className="list-main">
                <span className="who">
                  <strong><FileText aria-hidden="true" strokeWidth={1.75} className="inline-icon" /> {i.kind === "credit" ? "Avoir" : "Facture"} {i.number}</strong>
                  <span className="meta">
                    {i.kind === "credit" ? "−" : ""}{formatMAD(i.ttc_c)} TTC, le {day(i.issued_on)}
                    {i.kind === "credit" && i.link ? `. Annule ${i.link} : ${i.reason}` : ""}
                  </span>
                </span>
                {i.kind === "invoice" && i.link && <span className="pill pill-bad">Annulée par {i.link}</span>}
              </div>
              <div className="row">
                <a className="btn btn-quiet btn-small" href={`/admin/invoices/${i.number}/pdf`} target="_blank" rel="noopener">Voir le PDF</a>
                <a className="btn btn-quiet btn-small" href={`/admin/invoices/${i.number}/pdf?telecharger`}>Télécharger</a>
                {email && <EmailInvoice number={i.number} kind={i.kind} email={email} lang={lang} atelier={atelier} />}
                {manager && i.kind === "invoice" && !i.link && <CancelInvoice id={i.id} number={i.number} />}
              </div>
            </li>
          ))}
        </ul>
      ) : ready && <p className="meta">Pas encore de facture pour cette commande.</p>}
      {live.length === 0 && invoices.length > 0 && !whole && payables.length === 0 && <p className="meta">Plus rien à facturer.</p>}
    </section>
  );
}

function IssueForm({ orderId, whole, payables, buyer, pro }: { orderId: string; whole: boolean; payables: Payable[]; buyer: Buyer; pro: boolean }) {
  const [state, act, busy] = useActionState(issueInvoice, start);
  // open from the answer number it was opened at; a later success closes it, the list shows the new invoice
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const open = openedAt !== null && !(state.ok && state.seq > openedAt);
  const setOpen = (on: boolean) => setOpenedAt(on ? state.seq : null);
  if (!open) {
    return (
      <div className="stack-s">
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        <div><button type="button" className="btn btn-small" data-invoice-open onClick={() => setOpen(true)}>Faire une facture</button></div>
      </div>
    );
  }
  return (
    <form key={state.seq} action={act} className="panel stack" data-invoice-form>
      <input type="hidden" name="order" value={orderId} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>Ce que la facture couvre</legend>
        <div className="choices">
          {whole && (
            <label className="choice">
              <input type="radio" name="payment" value="" defaultChecked />
              <span>Toute la commande</span>
            </label>
          )}
          {payables.map((p, k) => (
            <label key={p.id} className="choice">
              <input type="radio" name="payment" value={p.id} defaultChecked={!whole && k === 0} />
              <span>{p.label}</span>
            </label>
          ))}
        </div>
        {whole && <p className="help">Toute la commande : une seule facture, avec ce qui est déjà payé et ce qui reste. Un paiement : une facture pour cet argent reçu.</p>}
      </fieldset>
      <label className="field">
        <span>Nom sur la facture</span>
        <input name="name" defaultValue={buyer.name} maxLength={160} autoComplete="off" />
      </label>
      <label className="field">
        <span>Adresse</span>
        <textarea name="address" rows={2} defaultValue={buyer.address} maxLength={300} />
      </label>
      <label className="field">
        <span>ICE du client{pro ? "" : " (facultatif)"}</span>
        <input name="ice" inputMode="numeric" defaultValue={buyer.ice} autoComplete="off" required={pro} aria-describedby="inv-ice-help" />
        <span className="help" id="inv-ice-help">{pro ? "Obligatoire pour un professionnel : 15 chiffres." : "Seulement si le client le demande : 15 chiffres."}</span>
      </label>
      <p className="help">Une facture émise ne change plus. Une erreur se corrige par un avoir, puis une nouvelle facture.</p>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-small" disabled={busy} data-invoice-issue>{busy ? "Émission…" : "Émettre la facture"}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </form>
  );
}

function CancelInvoice({ id, number }: { id: string; number: string }) {
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(cancelInvoice, start);
  if (!open) return <button type="button" className="link-btn link" data-invoice-cancel onClick={() => setOpen(true)}>Annuler par un avoir</button>;
  return (
    <form action={act} className="panel stack-s" data-cancel-form>
      <input type="hidden" name="invoice" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>Pourquoi annuler {number} ?</span>
        <input name="reason" maxLength={500} required autoFocus placeholder="Erreur de nom, commande annulée…" />
      </label>
      <p className="help">Un avoir du même montant est émis. La facture reste dans les comptes, marquée annulée.</p>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-danger btn-small" disabled={busy}>{busy ? "…" : "Émettre l'avoir"}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>Retour</button>
      </div>
    </form>
  );
}

function EmailInvoice({ number, kind, email, lang, atelier }: { number: string; kind: "invoice" | "credit"; email: string; lang: string; atelier: string }) {
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(emailInvoice, start);
  const en = lang === "en";
  const what = kind === "credit" ? (en ? "credit note" : "l'avoir") : en ? "invoice" : "la facture";
  const subject = en ? `${kind === "credit" ? "Credit note" : "Invoice"} ${number}, ${atelier}` : `${kind === "credit" ? "Avoir" : "Facture"} ${number}, ${atelier}`;
  const body = en
    ? `Hello,\n\nPlease find attached ${what} ${number}.\n\nBest regards,\n${atelier}`
    : `Bonjour,\n\nVous trouverez ci-joint ${what} ${number}.\n\nCordialement,\n${atelier}`;
  if (state.ok) return <span className="meta" role="status">{state.ok}</span>;
  if (!open) return <button type="button" className="btn btn-quiet btn-small" data-invoice-email onClick={() => setOpen(true)}>Envoyer par e-mail</button>;
  return (
    <form action={act} className="panel stack-s" data-email-form>
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="seq" value={state.seq} />
      <p className="meta">À {email}, PDF joint.</p>
      <label className="field"><span>Objet</span><input name="subject" defaultValue={subject} maxLength={200} /></label>
      <label className="field"><span>Message</span><textarea name="body" rows={5} defaultValue={body} maxLength={8000} /></label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-small" disabled={busy}>{busy ? "Envoi…" : "Envoyer"}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </form>
  );
}

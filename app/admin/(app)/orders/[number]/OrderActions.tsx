"use client";
import { Banknote, MessageCircle } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { formatMAD, toInput } from "@/lib/money";
import { DEPOSIT_OUTCOME, ORDER_STATUS, ORDER_STEPS, PAY_KIND, PAY_METHOD, type DepositOutcome, type PayKind, type PayMethod } from "@/lib/quotes/labels";
import { Alert } from "../../../Alert";
import { type ActState, addOrderNote, cancelOrder, changePrice, courierPaid, logOrderReply, recordPayment, setOrderStep, voidPayment } from "../actions";

const start: ActState = { seq: 0 };
const METHODS = (Object.keys(PAY_METHOD) as PayMethod[]).filter((m) => m !== "cmi");

/** "Encaisser": the form opens with what is most likely (the deposit still due, else the balance) */
export function PaymentBar({ id, left, depositLeft, today, manager, paid, reminder }: {
  id: string; left: number; depositLeft: number; today: string; manager: boolean; paid: number;
  /** wa.me link with the reminder written in, or null */
  reminder: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  return (
    <div className="stack">
      <div className="reply-bar">
        {(left > 0 || manager) && (
          // nothing left to collect: only the manager's refund remains, as a quiet button
          <button type="button" className={left > 0 ? "btn" : "btn btn-quiet"} data-pay aria-expanded={open} onClick={() => setOpen(!open)}>
            <Banknote aria-hidden="true" strokeWidth={1.75} />{left > 0 ? "Encaisser" : "Rembourser"}
          </button>
        )}
        {reminder && left > 0 && (
          <a className="btn btn-wa" href={reminder} target="_blank" rel="noopener" data-remind
            onClick={() => run(async () => setError((await logOrderReply(id, "whatsapp", depositLeft > 0 ? "Rappel de l'acompte" : "Rappel du solde")).error))}>
            <MessageCircle aria-hidden="true" strokeWidth={1.75} />{depositLeft > 0 ? "Rappeler l'acompte" : "Rappeler le solde"}
          </a>
        )}
      </div>
      {error && <Alert kind="bad">{error}</Alert>}
      {open && <PaymentForm id={id} left={left} depositLeft={depositLeft} today={today} manager={manager} paid={paid} onDone={() => setOpen(false)} />}
    </div>
  );
}

/** the payment form on its own: PaymentBar opens it, and so does the order's primary action */
export function PaymentForm({ id, left, depositLeft, today, manager, paid, onDone }: {
  id: string; left: number; depositLeft: number; today: string; manager: boolean; paid: number; onDone: () => void;
}) {
  const [state, act, busy] = useActionState(recordPayment, start);
  const [kind, setKind] = useState<PayKind>(left <= 0 ? "refund" : depositLeft > 0 ? "deposit" : "balance");
  const [amount, setAmount] = useState(toInput(kind === "deposit" ? depositLeft : kind === "refund" ? paid : left));
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { field.current?.focus(); }, []);
  useEffect(() => { if (state.ok) onDone(); }, [state, onDone]);
  const kinds = (Object.keys(PAY_KIND) as PayKind[]).filter((k) => (k === "refund" ? manager && paid > 0 : left > 0));
  const pick = (k: PayKind) => {
    setKind(k);
    setAmount(toInput(k === "deposit" ? depositLeft || left : k === "refund" ? paid : left));
  };
  return (
    <form action={act} className="panel stack" data-payment-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>Quoi ?</legend>
        <div className="choices">
          {kinds.map((k) => (
            <label key={k} className="choice">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => pick(k)} />
              <span>{PAY_KIND[k]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid-2">
        <label className="field">
          <span>Montant (MAD)</span>
          <input ref={field} name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <small className="meta">{kind === "refund" ? `Payé jusqu'ici : ${formatMAD(paid)}` : `Reste à payer : ${formatMAD(left)}`}</small>
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" name="received_on" defaultValue={today} max={today} required />
        </label>
      </div>
      <label className="field">
        <span>Comment ?</span>
        <select name="method" defaultValue="cash" required>
          {METHODS.map((m) => <option key={m} value={m}>{PAY_METHOD[m]}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Note <small>(facultatif : n° de chèque, de virement, coursier…)</small></span>
        <input name="note" maxLength={500} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} data-agent-confirm>{busy ? "Enregistrement…" : kind === "refund" ? "Noter le remboursement" : "Noter le paiement"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

export function CourierPaidButton({ payment, today }: { payment: string; today: string }) {
  const [state, act, busy] = useActionState(courierPaid, start);
  return (
    <form action={act} className="row" data-courier-paid>
      <input type="hidden" name="payment" value={payment} />
      <input type="hidden" name="on" value={today} />
      <input type="hidden" name="seq" value={state.seq} />
      <button className="btn btn-quiet btn-small" disabled={busy}>{busy ? "Enregistrement…" : "Le coursier a payé"}</button>
      {state.error && <span className="msg-error" role="alert">{state.error}</span>}
    </form>
  );
}

export function VoidPayment({ payment }: { payment: string }) {
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(voidPayment, start);
  if (!open) return <button type="button" className="link-btn link" onClick={() => setOpen(true)}>Barrer</button>;
  return (
    <form action={act} className="panel stack-s" data-void-form>
      <input type="hidden" name="payment" value={payment} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>Pourquoi barrer ce paiement ?</span>
        <input name="reason" maxLength={500} required autoFocus placeholder="Saisi deux fois, mauvais montant…" />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-danger btn-small" disabled={busy}>{busy ? "…" : "Barrer le paiement"}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>Annuler</button>
      </div>
    </form>
  );
}

export function StepForm({ id, version, status, due }: { id: string; version: number; status: string; due: string }) {
  const [state, act, busy] = useActionState(setOrderStep, start);
  return (
    <form key={`${version}|${state.seq}`} action={act} className="stack" data-step-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>Étape</span>
        <select name="status" defaultValue={status}>
          {ORDER_STEPS.map((s) => <option key={s} value={s}>{ORDER_STATUS[s]}</option>)}
        </select>
      </label>
      <label className="field">
        <span>Date promise au client <small>(facultatif)</small></span>
        <input type="date" name="due_on" defaultValue={due} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-quiet" disabled={busy} data-agent-confirm>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {state.ok && <span className="msg-ok" role="status">{state.ok}</span>}
      </div>
    </form>
  );
}

/** the manager's two forms: a new agreed price, or cancelling */
export function ManagerForms({ id, version, agreed, paid }: { id: string; version: number; agreed: number; paid: number }) {
  const [open, setOpen] = useState<"price" | "cancel" | null>(null);
  const [price, priceAct, priceBusy] = useActionState(changePrice, start);
  const [cancel, cancelAct, cancelBusy] = useActionState(cancelOrder, start);
  // a saved price closes its form (adjusted while rendering, once per save)
  const [closed, setClosed] = useState(0);
  if (price.ok && price.seq !== closed) {
    setClosed(price.seq);
    setOpen(null);
  }
  return (
    <div className="stack">
      <div className="row">
        <button type="button" className="btn btn-quiet btn-small" aria-expanded={open === "price"} data-change-price onClick={() => setOpen(open === "price" ? null : "price")}>Changer le prix</button>
        <button type="button" className="btn btn-quiet btn-small" aria-expanded={open === "cancel"} data-cancel-order onClick={() => setOpen(open === "cancel" ? null : "cancel")}>Annuler la commande</button>
      </div>
      {price.ok && <span className="msg-ok" role="status">{price.ok}</span>}
      {open === "price" && (
        <form action={priceAct} className="panel stack" data-price-form>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="seq" value={price.seq} />
          <label className="field">
            <span>Nouveau prix convenu (MAD)</span>
            <input name="amount" inputMode="decimal" defaultValue={toInput(agreed)} required autoFocus />
          </label>
          <label className="field">
            <span>Raison <small>(gardée dans l&apos;historique)</small></span>
            <input name="reason" maxLength={500} required placeholder="Geste commercial, option ajoutée…" />
          </label>
          {price.error && <Alert kind="bad">{price.error}</Alert>}
          <div className="row">
            <button className="btn" disabled={priceBusy}>{priceBusy ? "Enregistrement…" : "Changer le prix"}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(null)}>Annuler</button>
          </div>
        </form>
      )}
      {open === "cancel" && (
        <form action={cancelAct} className="panel stack" data-cancel-form>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="seq" value={cancel.seq} />
          <label className="field">
            <span>Pourquoi ?</span>
            <input name="reason" maxLength={500} required autoFocus />
          </label>
          {paid > 0 && (
            <fieldset className="stack-s">
              <legend>Le client a déjà payé {formatMAD(paid)}. Cet argent est :</legend>
              <div className="choices">
                {(Object.keys(DEPOSIT_OUTCOME) as DepositOutcome[]).map((k) => (
                  <label key={k} className="choice"><input type="radio" name="outcome" value={k} required /><span>{DEPOSIT_OUTCOME[k]}</span></label>
                ))}
              </div>
              <p className="meta">Pour un remboursement, notez-le ensuite avec « Encaisser », « Remboursement ».</p>
            </fieldset>
          )}
          {cancel.error && <Alert kind="bad">{cancel.error}</Alert>}
          <div className="row">
            <button className="btn btn-danger" disabled={cancelBusy}>{cancelBusy ? "Annulation…" : "Annuler la commande"}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(null)}>Garder la commande</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function OrderNoteForm({ id }: { id: string }) {
  const [state, act, busy] = useActionState(addOrderNote, start);
  return (
    <form key={state.ok ? state.seq : "note"} action={act} className="stack-s note-form" data-note-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>Note interne</span>
        <textarea name="body" rows={2} maxLength={4000} placeholder="Visible par l'équipe seulement" />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-quiet btn-small" disabled={busy}>{busy ? "Ajout…" : "Ajouter la note"}</button>
        {state.ok && <span className="msg-ok" role="status">{state.ok}</span>}
      </div>
    </form>
  );
}

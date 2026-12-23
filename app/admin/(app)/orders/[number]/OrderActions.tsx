"use client";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { Banknote } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { formatMAD, parseMAD, toInput } from "@/lib/money";
import { play } from "@/lib/admin/sound";
import { DEPOSIT_OUTCOME, PAY_KIND, PAY_METHOD, type DepositOutcome, type PayKind, type PayMethod } from "@/lib/quotes/labels";
import { Alert } from "../../../Alert";
import { ChoiceCards, choiceGridLook, toast } from "@/components/admin/ui";
import { type ActState, addOrderNote, cancelOrder, changePrice, courierPaid, recordPayment, voidPayment } from "../actions";

const start: ActState = { seq: 0 };
const METHODS = (Object.keys(PAY_METHOD) as PayMethod[]).filter((m) => m !== "cmi");

/**
 * "Encaisser" in the Paiements tab: the form opens with what is most likely (the deposit still due,
 * else the balance). When the record's primary is already "Encaisser", the tab shows no second one.
 * Reminders to the client are in the record's "Envoyer ▾".
 */
export function PaymentBar({ id, left, depositLeft, today, manager, paid, primaryPays }: {
  id: string; left: number; depositLeft: number; today: string; manager: boolean; paid: number;
  primaryPays: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (primaryPays && left > 0) return null;
  return (
    <div className="stack">
      {(left > 0 || manager) && (
        <div className="reply-bar">
          {/* nothing left to collect: only the manager's refund remains, as a quiet button */}
          <button type="button" className={left > 0 ? "btn" : "btn btn-quiet"} data-pay aria-expanded={open} onClick={() => setOpen(!open)}>
            <Banknote aria-hidden="true" strokeWidth={1.75} />{left > 0 ? t("Encaisser") : t("Rembourser")}
          </button>
        </div>
      )}
      {open && <PaymentForm id={id} left={left} depositLeft={depositLeft} today={today} manager={manager} paid={paid} onDone={() => setOpen(false)} />}
    </div>
  );
}

/** the payment form on its own: PaymentBar opens it, and so does the order's primary action */
export function PaymentForm({ id, left, depositLeft, today, manager, paid, onDone }: {
  id: string; left: number; depositLeft: number; today: string; manager: boolean; paid: number; onDone: () => void;
}) {
  const t = useT();
  const [state, act, busy] = useActionState(recordPayment, start);
  const [kind, setKind] = useState<PayKind>(left <= 0 ? "refund" : depositLeft > 0 ? "deposit" : "balance");
  const [amount, setAmount] = useState(toInput(kind === "deposit" ? depositLeft : kind === "refund" ? paid : left));
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { field.current?.focus(); }, []);
  // the form closes and the amounts are further down the phone: say that the money is recorded
  useEffect(() => { if (state.ok) { toast(state.ok); onDone(); } }, [state, onDone]);
  // a payment that clears what is left is a moment: the celebration, once per answer (CON-348)
  const cleared = kind !== "refund" && left > 0 && (parseMAD(amount) ?? 0) >= left;
  const clearedRef = useRef(cleared);
  useEffect(() => { clearedRef.current = cleared; });
  useEffect(() => { if (state.ok) play(clearedRef.current ? "celebration" : "success"); }, [state]);
  const kinds = (Object.keys(PAY_KIND) as PayKind[]).filter((k) => (k === "refund" ? manager && paid > 0 : left > 0));
  const pick = (k: PayKind) => {
    setKind(k);
    setAmount(toInput(k === "deposit" ? depositLeft || left : k === "refund" ? paid : left));
  };
  return (
    <form onReset={keepTyped} action={act} className="panel stack" data-payment-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <fieldset className="stack-s">
        <legend>{t("Quoi ?")}</legend>
        <ChoiceCards name="kind" choices={kinds.map((k) => ({ value: k, label: t(PAY_KIND[k]) }))} value={kind} onChange={pick} className={choiceGridLook} />
      </fieldset>
      <div className="grid-2">
        <label className="field">
          <span>{t("Montant (MAD)")}</span>
          <input ref={field} name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <small className="meta">{kind === "refund" ? t("Payé jusqu'ici : {amount}", { amount: formatMAD(paid) }) : t("Reste à payer : {amount}", { amount: formatMAD(left) })}</small>
        </label>
        <label className="field">
          <span>{t("Date")}</span>
          <input type="date" name="received_on" defaultValue={today} max={today} required />
        </label>
      </div>
      <label className="field">
        <span>{t("Comment ?")}</span>
        <select name="method" defaultValue="cash" required>
          {METHODS.map((m) => <option key={m} value={m}>{t(PAY_METHOD[m])}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{t("Note")} <small>{t("(facultatif : n° de chèque, de virement, coursier…)")}</small></span>
        <input name="note" maxLength={500} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} data-agent-confirm>{busy ? t("Enregistrement…") : kind === "refund" ? t("Noter le remboursement") : t("Noter le paiement")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

export function CourierPaidButton({ payment, today }: { payment: string; today: string }) {
  const t = useT();
  const [state, act, busy] = useActionState(courierPaid, start);
  return (
    <form action={act} className="row" data-courier-paid>
      <input type="hidden" name="payment" value={payment} />
      <input type="hidden" name="on" value={today} />
      <input type="hidden" name="seq" value={state.seq} />
      <button className="btn btn-quiet btn-small" disabled={busy}>{busy ? t("Enregistrement…") : t("Le coursier a payé")}</button>
      {state.error && <span className="msg-error" role="alert">{state.error}</span>}
    </form>
  );
}

export function VoidPayment({ payment }: { payment: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState(voidPayment, start);
  if (!open) return <button type="button" className="link-btn link" onClick={() => setOpen(true)}>{t("Barrer")}</button>;
  return (
    <form onReset={keepTyped} action={act} className="panel stack-s" data-void-form>
      <input type="hidden" name="payment" value={payment} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>{t("Pourquoi barrer ce paiement ?")}</span>
        <input name="reason" maxLength={500} required autoFocus placeholder={t("Saisi deux fois, mauvais montant…")} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-danger btn-small" disabled={busy}>{busy ? "…" : t("Barrer le paiement")}</button>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setOpen(false)}>{t("Annuler")}</button>
      </div>
    </form>
  );
}

/** the manager's two forms, opened from the record's "…": a new agreed price, or cancelling */
export function ManagerForms({ id, version, agreed, paid, open, onDone }: {
  id: string; version: number; agreed: number; paid: number; open: "price" | "cancel"; onDone: () => void;
}) {
  const t = useT();
  const [price, priceAct, priceBusy] = useActionState(changePrice, start);
  const [cancel, cancelAct, cancelBusy] = useActionState(cancelOrder, start);
  // a saved price says so and closes its form; a cancelled order redraws the whole page
  useEffect(() => {
    if (!price.ok) return;
    toast(t(price.ok));
    onDone();
  }, [price, onDone, t]);
  return open === "price" ? (
    <form onReset={keepTyped} action={priceAct} className="panel stack" data-price-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={price.seq} />
      <label className="field">
        <span>{t("Nouveau prix convenu (MAD)")}</span>
        <input name="amount" inputMode="decimal" defaultValue={toInput(agreed)} required autoFocus />
      </label>
      <label className="field">
        <span>{t("Raison")} <small>{t("(gardée dans l'historique)")}</small></span>
        <input name="reason" maxLength={500} required placeholder={t("Geste commercial, option ajoutée…")} />
      </label>
      {price.error && <Alert kind="bad">{price.error}</Alert>}
      <div className="row">
        <button className="btn" disabled={priceBusy}>{priceBusy ? t("Enregistrement…") : t("Changer le prix")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Annuler")}</button>
      </div>
    </form>
  ) : (
    <form onReset={keepTyped} action={cancelAct} className="panel stack" data-cancel-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={cancel.seq} />
      <label className="field">
        <span>{t("Pourquoi ?")}</span>
        <input name="reason" maxLength={500} required autoFocus />
      </label>
      {paid > 0 && (
        <fieldset className="stack-s">
          <legend>{t("Le client a déjà payé {amount}. Cet argent est :", { amount: formatMAD(paid) })}</legend>
          <ChoiceCards name="outcome" choices={(Object.keys(DEPOSIT_OUTCOME) as DepositOutcome[]).map((k) => ({ value: k, label: t(DEPOSIT_OUTCOME[k]) }))}
            className={choiceGridLook} inputProps={{ required: true }} />
          <p className="meta">{t("Pour un remboursement, notez-le ensuite avec « Encaisser », « Remboursement ».")}</p>
        </fieldset>
      )}
      {cancel.error && <Alert kind="bad">{cancel.error}</Alert>}
      <div className="row">
        <button className="btn btn-danger" disabled={cancelBusy}>{cancelBusy ? t("Annulation…") : t("Annuler la commande")}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>{t("Garder la commande")}</button>
      </div>
    </form>
  );
}

export function OrderNoteForm({ id }: { id: string }) {
  const t = useT();
  const [state, act, busy] = useActionState(addOrderNote, start);
  return (
    <form key={state.ok ? state.seq : "note"} onReset={keepTyped} action={act} className="stack-s note-form" data-note-form>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seq" value={state.seq} />
      <label className="field">
        <span>{t("Note interne")}</span>
        <textarea name="body" rows={2} maxLength={4000} placeholder={t("Visible par l'équipe seulement")} />
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <div className="row">
        <button className="btn btn-quiet btn-small" disabled={busy}>{busy ? t("Ajout…") : t("Ajouter la note")}</button>
        {state.ok && <span className="msg-ok" role="status">{state.ok}</span>}
      </div>
    </form>
  );
}

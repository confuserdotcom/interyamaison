"use client";
import { useT } from "@/app/admin/Providers";
import { keepTyped } from "@/lib/admin/forms";
import { Banknote } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { formatMAD, toInput } from "@/lib/money";
import { PAY_METHOD, type PayMethod } from "@/lib/quotes/labels";
import { Alert } from "../../../Alert";
import { type PayState, recordShopPayment } from "../actions";

const METHODS = (Object.keys(PAY_METHOD) as PayMethod[]).filter((m) => m !== "cmi");

/**
 * "Encaisser" on a web order (CON-52): the money goes in the one payments ledger with its method
 * and date. Opens with what is most likely: the deposit still due, else what is left.
 */
export function ShopPaymentBar({ ref_, leftC, depositLeftC, today }: { ref_: string; leftC: number; depositLeftC: number; today: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, act, busy] = useActionState<PayState, FormData>(recordShopPayment, { seq: 0 });
  const field = useRef<HTMLInputElement>(null);
  const seen = useRef(0);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  // close once a payment is recorded; the page refreshes with the new row
  useEffect(() => {
    if (state.ok && state.seq !== seen.current) { seen.current = state.seq; setOpen(false); }
  }, [state]);
  return (
    <div className="stack">
      {state.ok && !open && <Alert kind="ok">{state.ok}</Alert>}
      {!open ? (
        <div className="reply-bar">
          <button type="button" className="btn btn-quiet" data-shop-pay aria-expanded={false} onClick={() => setOpen(true)}>
            <Banknote aria-hidden="true" strokeWidth={1.75} />{t("Encaisser")}
          </button>
        </div>
      ) : (
        <form onReset={keepTyped} action={act} className="panel stack" data-shop-payment-form>
          <input type="hidden" name="ref" value={ref_} />
          <div className="grid-2">
            <label className="field">
              <span>{t("Montant (MAD)")}</span>
              <input ref={field} name="amount" inputMode="numeric" defaultValue={toInput(depositLeftC > 0 ? depositLeftC : leftC)} required />
              <small className="meta">
                {depositLeftC > 0
                  ? t("Acompte restant : {deposit}. Reste à payer : {left}", { deposit: formatMAD(depositLeftC), left: formatMAD(leftC) })
                  : t("Reste à payer : {amount}", { amount: formatMAD(leftC) })}
              </small>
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
            <button className="btn" disabled={busy} aria-busy={busy}>{busy ? t("Enregistrement…") : t("Noter le paiement")}</button>
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>{t("Annuler")}</button>
          </div>
        </form>
      )}
    </div>
  );
}

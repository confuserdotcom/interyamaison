"use client";
import { Btn } from "@/components/site/Btn";
import { useSyncExternalStore } from "react";
import { shopCopy } from "@/lib/shop/copy";
import { dueNow } from "@/lib/shop/dueNow";
import { type CartLine, type Totals, mad, orderMessage } from "@/lib/shop/order";
import type { PaymentId, ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";
import { SNAPSHOT } from "./Checkout";
import { LineList } from "./CartView";

/** `paid`: what the shop has recorded so far, whole dirhams (0 for the snapshot shown right after ordering) */
export type OrderView = { ref: string; lines: CartLine[]; totals: Totals; payment: PaymentId; name: string; city: string; stored: boolean; paid: number };

const noSub = () => () => {};
const readSnap = () => { try { return sessionStorage.getItem(SNAPSHOT); } catch { return null; } };

export function Done({ lang, s, refId, order, cmi, whatsapp, paid }: {
  lang: Locale; s: ShopSettings; refId: string; order: OrderView | null;
  cmi: { action: string; fields: Record<string, string> } | null; whatsapp: string | null; paid?: "1" | "0";
}) {
  const t = shopCopy[lang];
  const raw = useSyncExternalStore(noSub, readSnap, () => null);
  let o = order;
  if (!o && raw) {
    try {
      const snap = JSON.parse(raw);
      if (snap.ref === refId) o = { ref: snap.ref, lines: snap.lines, totals: snap.totals, payment: snap.payment, name: snap.name, city: "", stored: snap.stored, paid: 0 };
    } catch { /* no snapshot: show the number only */ }
  }
  // what is owed now, from what is already paid: never the deposit a second time (CON-221)
  const owed = o ? dueNow({ total: o.totals.total, deposit: o.totals.deposit, paid: o.paid }) : null;
  const due = owed?.amount ?? 0;
  const msg = o ? orderMessage(refId, o.lines, o.totals, { name: o.name, city: o.city, payment: o.payment, lang }) : `${lang === "fr" ? "Bonjour, ma commande" : "Hello, my order"} ${refId}`;
  const wa = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}` : null;
  const pi = t.payInfo;

  return (
    <div className="done">
      <header className="done-head">
        <div data-reveal data-enter>
          <div className="done-arch">
            <p className="tag">{t.done.ref}</p>
            <h1 className="done-ref">{refId}</h1>
          </div>
        </div>
        <p className="done-title lede">{t.done.title}</p>
        <p className="done-note">{t.done.printable}</p>
        {paid === "1" && <p className="ok-note" role="status">{lang === "fr" ? "Paiement reçu. Merci !" : "Payment received. Thank you!"}</p>}
        {paid === "0" && <p className="form-error" role="alert">{lang === "fr" ? "Le paiement n’a pas abouti. Vous pouvez réessayer ou choisir un autre moyen sur WhatsApp." : "Payment did not go through. Try again or pick another method on WhatsApp."}</p>}
      </header>

      {o && !o.stored && <p className="form-error done-alert" role="alert">{t.done.notStored}</p>}

      {wa && (
        <div className="done-wa">
          <Btn href={wa}>{t.done.whatsapp}</Btn>
          <p className="done-note">{t.done.whatsappWhy}</p>
        </div>
      )}

      <div className="done-grid">
        <section>
          <h2 className="done-h">{t.done.payTitle}</h2>
          {o && owed?.stage === "paid" ? (
            <div className="pay-box" data-due="0" data-due-stage="paid"><p className="ok-note" role="status">{pi.paidAll}</p></div>
          ) : o && owed ? (
            <div className="pay-box" data-due={due} data-due-stage={owed.stage}>
              <p><b>{t.pay[o.payment].t}</b></p>
              <dl>
                <div><dt>{pi.amount}</dt><dd>{mad(due, lang)}{owed.stage !== "full" ? ` (${pi.stage[owed.stage]})` : ""}</dd></div>
                <div><dt>{pi.ref}</dt><dd>{refId}</dd></div>
                {o.payment === "transfer" && (<>
                  <div><dt>{pi.holder}</dt><dd>{s.bank.holder}</dd></div>
                  <div><dt>{pi.bank}</dt><dd>{s.bank.bank}</dd></div>
                  <div><dt>{pi.rib}</dt><dd className="mono">{s.bank.rib}</dd></div>
                  <div><dt>{pi.iban}</dt><dd className="mono">{s.bank.iban}</dd></div>
                  <div><dt>{pi.swift}</dt><dd className="mono">{s.bank.swift}</dd></div>
                </>)}
                {(o.payment === "cashplus" || o.payment === "wafacash") && (<>
                  <div><dt>{pi.receiver}</dt><dd>{s.transfer.name}</dd></div>
                  <div><dt>{pi.city}</dt><dd>{s.transfer.city}</dd></div>
                </>)}
                {o.payment === "paypal" && <div><dt>EUR</dt><dd>≈ {Math.ceil(due / s.paypal.eurRate)} €</dd></div>}
              </dl>
              {["transfer", "cashplus", "wafacash"].includes(o.payment) && <p className="done-note">{pi.sendProof}</p>}
              {o.payment === "card" && (cmi ? (
                <form method="post" action={cmi.action}>
                  {Object.entries(cmi.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                  <button className="btn btn--primary">{t.done.payNow} — {mad(due, lang)}</button>
                </form>
              ) : <p className="done-note">{pi.cardSoon}</p>)}
              {o.payment === "paypal" && (s.paypal.link ? <a className="btn btn--primary" href={`${s.paypal.link.replace(/\/$/, "")}/${Math.ceil(due / s.paypal.eurRate)}EUR`} rel="noopener">{t.done.payNow}</a> : <p className="done-note">{pi.paypalSoon}</p>)}
              {o.payment === "showroom" && <p className="done-note">{pi.showroom}</p>}
              {o.payment === "cod" && <p className="done-note">{pi.cod}</p>}
            </div>
          ) : <p className="done-note">{pi.ref} : {refId}</p>}
        </section>
        <section>
          <h2 className="done-h">{t.done.next}</h2>
          <ol className="steps">{t.done.steps(s.promise.callbackHours).map((x) => <li key={x}>{x}</li>)}</ol>
          {o && <LineList lines={o.lines} lang={lang} editable={false} />}
          {o && <p className="done-total">{t.cart.total} : <b>{o.totals.estimate ? "≈ " : ""}{mad(o.totals.total, lang)}</b></p>}
          <Btn variant="text" href={`/${lang}/catalogue`}>{t.done.another}</Btn>
        </section>
      </div>
    </div>
  );
}

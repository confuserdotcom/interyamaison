"use client";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { shopCopy } from "@/lib/shop/copy";
import { type CartLine, type Totals, mad, orderMessage } from "@/lib/shop/order";
import type { PaymentId, ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";
import { SNAPSHOT } from "./Checkout";
import { LineList } from "./CartView";

export type OrderView = { ref: string; lines: CartLine[]; totals: Totals; payment: PaymentId; name: string; city: string; stored: boolean };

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
      if (snap.ref === refId) o = { ref: snap.ref, lines: snap.lines, totals: snap.totals, payment: snap.payment, name: snap.name, city: "", stored: snap.stored };
    } catch { /* no snapshot: show the number only */ }
  }
  const due = o ? (o.totals.deposit || o.totals.total) : 0;
  const msg = o ? orderMessage(refId, o.lines, o.totals, { name: o.name, city: o.city, payment: o.payment, lang }) : `${lang === "fr" ? "Bonjour, ma commande" : "Hello, my order"} ${refId}`;
  const wa = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(msg)}` : null;
  const pi = t.payInfo;

  return (
    <div className="done">
      <header className="done-head">
        <CheckCircle2 aria-hidden="true" strokeWidth={1} />
        <h1 className="caps">{t.done.title}</h1>
        <p className="done-ref"><span>{t.done.ref}</span><b>{refId}</b></p>
        <p className="note">{t.done.printable}</p>
        {paid === "1" && <p className="ok-note">{lang === "fr" ? "Paiement reçu. Merci !" : "Payment received. Thank you!"}</p>}
        {paid === "0" && <p className="form-error">{lang === "fr" ? "Le paiement n’a pas abouti. Vous pouvez réessayer ou choisir un autre moyen sur WhatsApp." : "Payment did not go through. Try again or pick another method on WhatsApp."}</p>}
      </header>

      {o && !o.stored && <p className="form-error center" role="alert">{t.done.notStored}</p>}

      {wa && (
        <div className="done-wa">
          <a className="btn btn-big" href={wa}>{t.done.whatsapp}</a>
          <p className="note">{t.done.whatsappWhy}</p>
        </div>
      )}

      <div className="done-grid">
        <section>
          <h2 className="caps-s">{t.done.payTitle}</h2>
          {o ? (
            <div className="pay-box">
              <p><b>{t.pay[o.payment].t}</b></p>
              <dl>
                <div><dt>{pi.amount}</dt><dd>{mad(due, lang)}{o.totals.deposit ? ` (${t.cart.deposit.toLowerCase()})` : ""}</dd></div>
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
              {["transfer", "cashplus", "wafacash"].includes(o.payment) && <p className="note">{pi.sendProof}</p>}
              {o.payment === "card" && (cmi ? (
                <form method="post" action={cmi.action}>
                  {Object.entries(cmi.fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                  <button className="btn">{t.done.payNow} — {mad(due, lang)}</button>
                </form>
              ) : <p className="note">{pi.cardSoon}</p>)}
              {o.payment === "paypal" && (s.paypal.link ? <a className="btn" href={`${s.paypal.link.replace(/\/$/, "")}/${Math.ceil(due / s.paypal.eurRate)}EUR`} rel="noopener">{t.done.payNow}</a> : <p className="note">{pi.paypalSoon}</p>)}
              {o.payment === "showroom" && <p className="note">{pi.showroom}</p>}
              {o.payment === "cod" && <p className="note">{pi.cod}</p>}
            </div>
          ) : <p className="note">{pi.ref} : {refId}</p>}
        </section>
        <section>
          <h2 className="caps-s">{t.done.next}</h2>
          <ol className="steps">{t.done.steps(s.promise.callbackHours).map((x) => <li key={x}>{x}</li>)}</ol>
          {o && <LineList lines={o.lines} lang={lang} editable={false} />}
          {o && <p className="done-total">{t.cart.total} : <b>{o.totals.estimate ? "≈ " : ""}{mad(o.totals.total, lang)}</b></p>}
          <Link className="quiet-link" href={`/${lang}/catalogue`}>{t.done.another}</Link>
        </section>
      </div>
    </div>
  );
}

"use client";
import { dateFormat } from "@/lib/intl";
import "@/app/track-steps.css";
import { Btn } from "@/components/site/Btn";
import { useSyncExternalStore } from "react";
import { TZ } from "@/lib/admin/time";
import type { atelierProgress } from "@/lib/shop/atelierProgress";
import { cartWords } from "@/lib/shop/copy/cart";
import { doneWords } from "@/lib/shop/copy/done";
import { payWords } from "@/lib/shop/copy/pay";
import { payInfoWords } from "@/lib/shop/copy/payInfo";
import { dueNow } from "@/lib/shop/dueNow";
import { type CartLine, type Totals, orderMessage } from "@/lib/shop/order";
import { mad } from "@/lib/shop/money";
import type { PayReturn } from "@/lib/shop/payReturn";
import type { PaymentId, ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";
import { TRACK_WORDS } from "@/lib/track/words";
import { CardPay } from "./CardPay";
import { SNAPSHOT } from "./Checkout";
import { LineList } from "./CartView";
import { payDetailsReady, takesReceipt } from "@/lib/shop/payGuide";
import type { PageReceipt } from "@/lib/shop/receipts";
import { KeepLink } from "./KeepLink";
import { PayBack } from "./PayBack";
import { PayGuide } from "./PayGuide";
import { Receipt } from "./Receipt";

/** `paid`: what the shop has recorded so far, whole dirhams (0 for the snapshot shown right after ordering) */
export type OrderView = { ref: string; lines: CartLine[]; totals: Totals; payment: PaymentId; name: string; city: string; stored: boolean; paid: number };

/** where the atelier order behind a converted web order stands (CON-220) */
export type Progress = ReturnType<typeof atelierProgress>;

const shortDay = (lang: Locale, iso: string) => dateFormat(lang, { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));

const noSub = () => () => {};
const readSnap = () => { try { return sessionStorage.getItem(SNAPSHOT); } catch { return null; } };

/**
 * `cardPay`: the server can take this order's card payment now; the CMI form itself is only built on Pay (CON-213).
 * `back`: what the page says on the client's return from CMI, worked out on the server (CON-225).
 */
export function Done({ lang, s, refId, order, progress = null, cardPay, whatsapp, back = { kind: "none" }, receipt = null, mailed = false }: {
  lang: Locale; s: ShopSettings; refId: string; order: OrderView | null; progress?: Progress | null;
  cardPay: boolean; whatsapp: string | null; back?: PayReturn;
  /** the last receipt the client sent (CON-298); `mailed`: this link also went to their e-mail (CON-297) */
  receipt?: PageReceipt | null; mailed?: boolean;
}) {
  const t = { cart: cartWords[lang], done: doneWords[lang], pay: payWords[lang], payInfo: payInfoWords[lang] };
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
  const w = TRACK_WORDS[lang];
  // the owner's bank details are still stand-ins: the client is told to wait for them, never shown them
  const ready = !o || payDetailsReady(o.payment, s);
  const canPay = o?.payment === "card" && cardPay && due > 0;
  // after a failed payment the Pay button sits with the message; while the bank's confirmation is
  // on its way there is none at all, so nobody pays twice
  const retry = back.kind === "failed" && canPay ? <CardPay lang={lang} refId={refId} label={`${t.payInfo.back.retry} — ${mad(due, lang)}`} /> : null;
  // just paid: the rest is not asked for on the same screen, so nobody pays it by mistake
  const payHere = back.kind === "none" || (back.kind === "failed" && !retry);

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
        <PayBack lang={lang} back={back} wa={wa} retry={retry} />
      </header>

      {o && !o.stored && <p className="form-error done-alert" role="alert">{t.done.notStored}</p>}

      {wa && (
        <div className="done-wa">
          <Btn href={wa}>{t.done.whatsapp}</Btn>
          <p className="done-note">{t.done.whatsappWhy}</p>
        </div>
      )}

      {o?.stored && <KeepLink lang={lang} refId={refId} mailed={mailed} />}

      <div className="done-grid">
        <section>
          <h2 className="done-h">{t.done.payTitle}</h2>
          {progress?.cancelled ? (
            <div className="pay-box" data-due="0" data-due-stage="cancelled"><p className="done-note">{w.cancelled}</p></div>
          ) : o && owed?.stage === "paid" ? (
            <div className="pay-box" data-due="0" data-due-stage="paid"><p className="ok-note" role="status">{pi.paidAll}</p></div>
          ) : o && owed ? (
            <div className="pay-box" data-due={due} data-due-stage={owed.stage}>
              <p><b>{t.pay[o.payment].t}</b></p>
              <dl>
                <div><dt>{pi.amount}</dt><dd>{mad(due, lang)}{owed.stage !== "full" ? ` (${pi.stage[owed.stage]})` : ""}</dd></div>
                <div><dt>{pi.ref}</dt><dd>{refId}</dd></div>
                {o.payment === "transfer" && ready && (<>
                  <div><dt>{pi.holder}</dt><dd>{s.bank.holder}</dd></div>
                  <div><dt>{pi.bank}</dt><dd>{s.bank.bank}</dd></div>
                  <div><dt>{pi.rib}</dt><dd className="mono">{s.bank.rib}</dd></div>
                  <div><dt>{pi.iban}</dt><dd className="mono">{s.bank.iban}</dd></div>
                  <div><dt>{pi.swift}</dt><dd className="mono">{s.bank.swift}</dd></div>
                </>)}
                {(o.payment === "cashplus" || o.payment === "wafacash") && ready && (<>
                  <div><dt>{pi.receiver}</dt><dd>{s.transfer.name}</dd></div>
                  <div><dt>{pi.city}</dt><dd>{s.transfer.city}</dd></div>
                </>)}
                {o.payment === "paypal" && <div><dt>EUR</dt><dd>≈ {Math.ceil(due / s.paypal.eurRate)} €</dd></div>}
              </dl>
              {!ready ? <p className="done-note" data-details-soon>{pi.detailsSoon}</p> : (o.payment !== "card" || canPay) && (o.payment !== "paypal" || s.paypal.link) && (
                <PayGuide id={o.payment} lang={lang} facts={{ amount: mad(due, lang), ref: refId, to: [s.transfer.name, s.transfer.city].filter(Boolean).join(", "), callbackHours: s.promise.callbackHours }} />
              )}
              {ready && o.stored && takesReceipt(o.payment) && <Receipt lang={lang} refId={refId} last={receipt} />}
              {o.payment === "card" && (!cardPay
                ? <p className="done-note">{pi.cardSoon}</p>
                : payHere ? <CardPay lang={lang} refId={refId} label={`${t.done.payNow} — ${mad(due, lang)}`} />
                : back.kind === "confirming" ? <p className="done-note">{pi.back.confirmingWhy}</p>
                : back.kind === "received" ? <p className="done-note" data-rest-later>{pi.back.restLater}</p> : null)}
              {o.payment === "paypal" && (s.paypal.link ? <a className="btn btn--primary" href={`${s.paypal.link.replace(/\/$/, "")}/${Math.ceil(due / s.paypal.eurRate)}EUR`} rel="noopener">{t.done.payNow}</a> : <p className="done-note">{pi.paypalSoon}</p>)}
              {o.payment === "showroom" && <p className="done-note">{pi.showroom}</p>}
              {o.payment === "cod" && <p className="done-note">{pi.cod}</p>}
            </div>
          ) : <p className="done-note">{pi.ref} : {refId}</p>}
        </section>
        <section>
          {progress ? (<>
            {/* the atelier has taken the order on: the client follows its steps, as on the tracking page */}
            <h2 className="done-h" id="h-progress">{w.now}</h2>
            {progress.onHold && <p className="done-note" role="status">{w.onHold}</p>}
            <ol className="track-steps done-progress" aria-labelledby="h-progress" data-atelier-stage={progress.current}>
              {progress.rows.map((r) => (
                <li key={r.stage} className={r.current ? "is-now" : r.done ? "is-done" : undefined} aria-current={r.current ? "step" : undefined} data-step={r.stage}>
                  <span className="track-dot" aria-hidden="true" />
                  <span className="track-step-name">{w.stages[r.stage]}</span>
                  {r.at && <time dateTime={r.at}>{shortDay(lang, r.at)}</time>}
                </li>
              ))}
            </ol>
          </>) : (<>
            <h2 className="done-h">{t.done.next}</h2>
            <ol className="steps">{t.done.steps(s.promise.callbackHours).map((x) => <li key={x}>{x}</li>)}</ol>
          </>)}
          {o && <LineList lines={o.lines} lang={lang} editable={false} link3d />}
          {o && <p className="done-note" data-delivery={o.totals.delivery}>{t.cart.delivery} : {o.totals.delivery ? mad(o.totals.delivery, lang) : t.cart.free}</p>}
          {o && <p className="done-total">{t.cart.total} : <b>{o.totals.estimate ? "≈ " : ""}{mad(o.totals.total, lang)}</b></p>}
          <Btn variant="secondary" className="done-more" href={`/${lang}/catalogue`}>{t.done.another}</Btn>
        </section>
      </div>
    </div>
  );
}

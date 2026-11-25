"use client";
import Link from "next/link";
import { Minus, Plus, X } from "lucide-react";
import { shopCopy } from "@/lib/shop/copy";
import { type CartLine, mad } from "@/lib/shop/order";
import type { Locale } from "@/lib/site";
import { cart, useCart } from "./cart";

export function LineList({ lines, lang, editable = true }: { lines: CartLine[]; lang: Locale; editable?: boolean }) {
  const t = shopCopy[lang].cart;
  return (
    <ul className="lines">
      {lines.map((l) => (
        <li key={l.id} className="line">
          {l.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={l.image} alt="" width={96} height={120} loading="lazy" />
          ) : <span className="line-ph" aria-hidden="true" />}
          <div className="line-text">
            <p className="line-title">{l.title}</p>
            <p className="line-detail">{l.detail}</p>
            {l.estimate && <p className="line-est">{t.estimate}</p>}
          </div>
          {editable ? (
            <div className="qty qty-s" role="group" aria-label={`${l.title}: ${l.qty}`}>
              <button type="button" onClick={() => cart.setQty(l.id, l.qty - 1)} aria-label="−"><Minus aria-hidden="true" strokeWidth={1.25} /></button>
              <output>{l.qty}</output>
              <button type="button" onClick={() => cart.setQty(l.id, l.qty + 1)} aria-label="+"><Plus aria-hidden="true" strokeWidth={1.25} /></button>
            </div>
          ) : <span className="line-q">× {l.qty}</span>}
          <p className="line-price">{l.estimate ? "≈ " : ""}{mad(l.unit * l.qty, lang)}</p>
          {editable && (
            <button type="button" className="line-x" onClick={() => cart.remove(l.id)} aria-label={`${t.remove} ${l.title}`}><X aria-hidden="true" strokeWidth={1.25} /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CartView({ lang }: { lang: Locale }) {
  const t = shopCopy[lang].cart;
  const lines = useCart();
  const sub = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const home = `/${lang}`;
  if (!lines.length) {
    return (
      <div className="cart-empty">
        <p>{t.empty}</p>
        <Link className="btn" href={`${home}/catalogue`}>{t.emptyCta}</Link>
      </div>
    );
  }
  return (
    <div className="cart-grid">
      <LineList lines={lines} lang={lang} />
      <aside className="cart-sum">
        <dl>
          <div><dt>{t.subtotal}</dt><dd>{mad(sub, lang)}</dd></div>
          <div><dt>{t.delivery}</dt><dd className="muted">{t.deliveryAtCheckout}</dd></div>
        </dl>
        {lines.some((l) => l.estimate) && <p className="note">{t.estimateNote}</p>}
        <Link className="btn btn-big" href={`${home}/commande`}>{t.checkout}</Link>
        <Link className="quiet-link" href={`${home}/catalogue`}>{t.continue}</Link>
      </aside>
    </div>
  );
}

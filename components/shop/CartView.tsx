"use client";
import { Minus, Plus, X } from "lucide-react";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { shopCopy } from "@/lib/shop/copy";
import { type CartLine, mad } from "@/lib/shop/order";
import type { Priced, Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { cart, useCart } from "./cart";
import { useLivePrices } from "./livePrices";
import { Price } from "./Price";

export function LineList({ lines, lang, editable = true }: { lines: CartLine[]; lang: Locale; editable?: boolean }) {
  const t = shopCopy[lang].cart;
  return (
    <ul className="lines">
      {lines.map((l) => (
        <li key={l.id} className="line">
          {l.image ? <Pic className="line-pic" src={l.image} alt="" w={96} h={120} sizes="96px" /> : <span className="line-ph" aria-hidden="true" />}
          <div className="line-text">
            <p className="line-title">{l.title}</p>
            <p className="line-detail">{l.detail}</p>
            {l.estimate && <p className="line-est">{t.estimate}</p>}
          </div>
          {editable ? (
            <div className="qty" role="group" aria-label={`${l.title}: ${l.qty}`}>
              <button type="button" onClick={() => cart.setQty(l.id, l.qty - 1)} aria-label="−"><Minus aria-hidden="true" strokeWidth={1.25} /></button>
              <output>{l.qty}</output>
              <button type="button" onClick={() => cart.setQty(l.id, l.qty + 1)} aria-label="+"><Plus aria-hidden="true" strokeWidth={1.25} /></button>
            </div>
          ) : <span className="line-q">× {l.qty}</span>}
          <p className="line-price"><Price unit={l.unit * l.qty} was={l.was && l.was * l.qty} approx={l.estimate} lang={lang} /></p>
          {editable && (
            <button type="button" className="line-x" onClick={() => cart.remove(l.id)} aria-label={`${t.remove} ${l.title}`}><X aria-hidden="true" strokeWidth={1.25} /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CartView({ lang, products, rates }: { lang: Locale; products: Priced[]; rates: Rates }) {
  const t = shopCopy[lang].cart;
  const lines = useLivePrices(useCart(), products, rates, lang);
  const sub = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const home = `/${lang}`;
  if (!lines.length) {
    return (
      <div className="cart-empty">
        <p className="h2">{t.empty}</p>
        <Btn href={`${home}/catalogue`}>{t.emptyCta}</Btn>
      </div>
    );
  }
  return (
    <div className="grid cart-grid">
      <LineList lines={lines} lang={lang} />
      <aside className="cart-sum">
        <dl>
          <div><dt>{t.subtotal}</dt><dd>{mad(sub, lang)}</dd></div>
          <div><dt>{t.delivery}</dt><dd className="muted">{t.deliveryAtCheckout}</dd></div>
        </dl>
        {lines.some((l) => l.estimate) && <p className="sum-note">{t.estimateNote}</p>}
        <Btn href={`${home}/commande`}>{t.checkout}</Btn>
        <Btn variant="text" href={`${home}/catalogue`}>{t.continue}</Btn>
      </aside>
    </div>
  );
}

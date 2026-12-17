"use client";
import { Minus, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { shopCopy } from "@/lib/shop/copy";
import { type LiveLine, mad } from "@/lib/shop/order";
import type { Priced, Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { cart, useCart } from "./cart";
import { useLivePrices } from "./livePrices";
import { Price } from "./Price";

/** Takes the client to the first line that blocks the order, on its remove button (CON-106). */
export const showGone = () => {
  const e = document.querySelector<HTMLElement>(".line-drop");
  e?.scrollIntoView({ block: "center" });
  e?.focus({ preventScroll: true });
};

/** The error's own word "WhatsApp" becomes the link, so the sentence never says it twice; a sentence without it gets the link after. */
export function WaLinked({ text, href }: { text: string; href?: string | null }) {
  if (!href) return <>{text}</>;
  const at = text.lastIndexOf("WhatsApp");
  if (at < 0) return <>{text} <a className="link" href={href}>WhatsApp</a></>;
  return <>{text.slice(0, at)}<a className="link" href={href}>WhatsApp</a>{text.slice(at + 8)}</>;
}

/**
 * The catalogue could not be read (CON-279): the lines stay, without prices, and the client is
 * told it is a passing problem, with a way to try again and WhatsApp. Nothing is marked as gone.
 */
export function CatalogueDown({ lang, whatsapp }: { lang: Locale; whatsapp?: string | null }) {
  const t = shopCopy[lang].cart;
  const router = useRouter();
  return (
    <>
      <p className="form-error" role="status"><WaLinked text={t.unreadable} href={whatsapp} /></p>
      <Btn onClick={() => router.refresh()}>{t.retry}</Btn>
    </>
  );
}

export function LineList({ lines, lang, editable = true, priced = true, onDrop }: { lines: LiveLine[]; lang: Locale; editable?: boolean; priced?: boolean; onDrop?: () => void }) {
  const t = shopCopy[lang].cart;
  // the button pressed goes away with its line: the focus moves to the next blocked line, or to the order button
  const drop = (id: string) => {
    cart.remove(id);
    onDrop?.();
    setTimeout(() => document.querySelector<HTMLElement>(".line-drop, .cart-sum .btn, .co-send")?.focus({ preventScroll: true }));
  };
  return (
    <ul className="lines">
      {lines.map((l) => l.gone ? (
        // no longer sold as chosen: no price and no quantity, only which piece it is and a way to remove it
        <li key={l.id} className="line" data-gone="">
          {l.image ? <Pic className="line-pic" src={l.image} alt="" w={96} h={120} sizes="96px" /> : <span className="line-ph" aria-hidden="true" />}
          <div className="line-text">
            <p className="line-title">{l.title}</p>
            <p className="line-detail">{l.detail}</p>
            <p className="line-gone">{t.gone}</p>
          </div>
          <button type="button" className="link line-drop" onClick={() => drop(l.id)} aria-label={`${t.remove} ${l.title}`}>{t.remove}</button>
        </li>
      ) : (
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
          {priced && <p className="line-price"><Price unit={l.unit * l.qty} was={l.was && l.was * l.qty} approx={l.estimate} lang={lang} /></p>}
          {editable && (
            <button type="button" className="line-x" onClick={() => cart.remove(l.id)} aria-label={`${t.remove} ${l.title}`}><X aria-hidden="true" strokeWidth={1.25} /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CartView({ lang, products, rates, unreadable = false, whatsapp }: { lang: Locale; products: Priced[]; rates: Rates; unreadable?: boolean; whatsapp?: string | null }) {
  const t = shopCopy[lang].cart;
  const lines = useLivePrices(useCart(), products, rates, lang, unreadable);
  const sold = lines.filter((l) => !l.gone);
  const gone = lines.length - sold.length;
  const sub = sold.reduce((n, l) => n + l.unit * l.qty, 0);
  const home = `/${lang}`;
  if (!lines.length) {
    return (
      <div className="cart-empty">
        <p className="h2">{t.empty}</p>
        <Btn href={`${home}/catalogue`}>{t.emptyCta}</Btn>
      </div>
    );
  }
  if (unreadable) {
    return (
      <div className="grid cart-grid">
        <LineList lines={lines} lang={lang} priced={false} />
        <aside className="cart-sum">
          <CatalogueDown lang={lang} whatsapp={whatsapp} />
          <Btn variant="text" href={`${home}/catalogue`}>{t.continue}</Btn>
        </aside>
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
        {sold.some((l) => l.estimate) && <p className="sum-note">{t.estimateNote}</p>}
        {gone > 0 && <p className="form-error" role="status">{t.goneNote(gone)}</p>}
        {gone > 0 ? <Btn onClick={showGone}>{t.goneShow}</Btn> : <Btn href={`${home}/commande`}>{t.checkout}</Btn>}
        <Btn variant="text" href={`${home}/catalogue`}>{t.continue}</Btn>
      </aside>
    </div>
  );
}

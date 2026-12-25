"use client";
import { X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Btn } from "@/components/site/Btn";
import { DressIt } from "@/components/boiserie/DressIt";
import { shapeOf } from "@/lib/boiserie";
import { Pic } from "@/components/site/Pic";
import { cartWords } from "@/lib/shop/copy/cart";
import { doneWords } from "@/lib/shop/copy/done";
import { productWords } from "@/lib/shop/copy/product";
import { type LiveLine, SHOWROOM_ZONE } from "@/lib/shop/order";
import { mad } from "@/lib/shop/money";
import { studioQuery } from "@/lib/design/orderLine";
import { deliveryFor } from "@/lib/shop/delivery";
import type { ShopSettings } from "@/lib/shop/settings";
import type { Priced, Rates } from "@/lib/shop/pricing";
import type { Locale } from "@/lib/site";
import { cart, useCart } from "./cart";
import { useLivePrices } from "./livePrices";
import { Price } from "./Price";
import { Qty } from "./Qty";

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
  const t = cartWords[lang];
  const router = useRouter();
  return (
    <>
      <p className="form-error" role="status"><WaLinked text={t.unreadable} href={whatsapp} /></p>
      <Btn onClick={() => router.refresh()}>{t.retry}</Btn>
    </>
  );
}

/** an order with nothing in it: the three ways to start one */
export function EmptyOrder({ lang }: { lang: Locale }) {
  const t = cartWords[lang];
  return (
    <div className="cart-empty">
      <p className="h2">{t.empty}</p>
      <p className="lede">{t.emptyWays}</p>
      <div className="cart-empty-ways">
        <Btn href={`/${lang}/catalogue`}>{t.emptyCta}</Btn>
        <Btn variant="secondary" href={`/${lang}/creer`}>{t.emptyCreate}</Btn>
        <Btn variant="secondary" href={`/${lang}/photo`}>{t.emptyPhoto}</Btn>
      </div>
    </div>
  );
}

/** the drawing of a piece made in the studio (it has no photograph), fetched only when an order holds one */
const LinePic = dynamic(() => import("./LinePic"), { loading: () => <span className="line-ph" aria-hidden="true" /> });

function Picture({ l }: { l: LiveLine }) {
  if (l.image) return <Pic className="line-pic" src={l.image} alt="" w={96} h={120} sizes="96px" />;
  return l.config || l.design ? <LinePic line={l} /> : <span className="line-ph" aria-hidden="true" />;
}

/** how long "Undo" stays after a line is taken out */
const UNDO_MS = 8000;

export function LineList({ lines, lang, editable = true, priced = true, link3d = false, onDrop, onRemove }: { lines: LiveLine[]; lang: Locale; editable?: boolean; link3d?: boolean; priced?: boolean; onDrop?: () => void; onRemove?: (l: LiveLine) => void }) {
  const t = cartWords[lang];
  // the button pressed goes away with its line: the focus moves to the next blocked line, or to the order button
  const drop = (id: string) => {
    cart.remove(id);
    onDrop?.();
    setTimeout(() => document.querySelector<HTMLElement>(".line-drop, .cart-sum .btn, .co-send")?.focus({ preventScroll: true }));
  };
  const remove = (l: LiveLine) => (onRemove ? onRemove(l) : cart.remove(l.id));
  return (
    <ul className="lines">
      {lines.map((l) => l.gone ? (
        // no longer sold as chosen: no price and no quantity, only which piece it is and a way to remove it
        <li key={l.id} className="line" data-gone="">
          <Picture l={l} />
          <div className="line-text">
            <p className="line-title">{l.title}</p>
            <p className="line-detail">{l.detail}</p>
            <p className="line-gone">{t.gone}</p>
          </div>
          <button type="button" className="link line-drop" onClick={() => drop(l.id)} aria-label={`${t.remove} ${l.title}`}>{t.remove}</button>
        </li>
      ) : (
        <li key={l.id} className="line">
          <Picture l={l} />
          <div className="line-text">
            <p className="line-title">{l.title}</p>
            <p className="line-detail">{l.detail}</p>
            {l.estimate && <p className="line-est">{t.estimate}</p>}
            {/* the piece as it was designed, from the order page (CON-297) */}
            {link3d && studioQuery(l) && <a className="link" href={`/${lang}/configurateur?${studioQuery(l)}`} data-open-3d>{doneWords[lang].open3d}</a>}
          </div>
          {editable ? (
            <Qty value={l.qty} onChange={(n) => cart.setQty(l.id, n)} onRemove={() => remove(l)} name={`${productWords[lang].qty}, ${l.title}`} lang={lang} />
          ) : <span className="line-q">× {l.qty}</span>}
          {priced && <p className="line-price"><Price unit={l.unit * l.qty} was={l.was && l.was * l.qty} approx={l.estimate} lang={lang} /></p>}
          {editable && (
            <button type="button" className="line-x" onClick={() => remove(l)} aria-label={`${t.remove} ${l.title}`}><X aria-hidden="true" strokeWidth={1.25} /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function CartView({ lang, products, rates, delivery, unreadable = false, whatsapp }: { lang: Locale; products: Priced[]; rates: Rates; delivery: Pick<ShopSettings, "zones" | "fragileExtra" | "large">; unreadable?: boolean; whatsapp?: string | null }) {
  const t = cartWords[lang];
  const kept = useCart();
  const lines = useLivePrices(kept, products, rates, lang, unreadable);
  // the line just taken out, so a slip of the finger on "−" is not a lost piece (CON-290)
  const [out, setOut] = useState<{ line: (typeof kept)[number]; at: number } | null>(null);
  useEffect(() => {
    if (!out) return;
    const id = setTimeout(() => setOut(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [out]);
  const remove = (l: LiveLine) => {
    const at = kept.findIndex((x) => x.id === l.id);
    if (at < 0) return;
    setOut({ line: kept[at], at });
    cart.remove(l.id);
    // the button pressed went away with its line: "Undo" takes the focus
    setTimeout(() => document.querySelector<HTMLElement>(".cart-undo button")?.focus({ preventScroll: true }));
  };
  const undo = (
    <div className="cart-undo" role="status">
      {out && <><span>{t.removed(out.line.title)}</span> <button type="button" className="link" onClick={() => { cart.restore(out.line, out.at); setOut(null); }}>{t.undo}</button></>}
    </div>
  );
  const sold = lines.filter((l) => !l.gone);
  const gone = lines.length - sold.length;
  // a mirror and no wood yet: the entrance around it is offered once, under the pieces (CON-448)
  const mirror = sold.map((l) => products.find((p) => p.slug === l.slug)).find((p) => p?.category === "miroirs");
  const sub = sold.reduce((n, l) => n + l.unit * l.qty, 0);
  const home = `/${lang}`;
  if (!lines.length) {
    return <>{undo}<EmptyOrder lang={lang} /></>;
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
  // worked out on these pieces, as the checkout will: a large one is not free in Oujda (CON-299)
  const at = (z: ShopSettings["zones"][number]) => deliveryFor(sold, z, delivery);
  const oujda = delivery.zones.find((z) => z.id === SHOWROOM_ZONE);
  const near = oujda && at(oujda);
  const beyond = delivery.zones.filter((z) => z.id !== SHOWROOM_ZONE && z.id !== "abroad").map((z) => at(z).amount);
  const price = (n: number) => (n ? mad(n, lang) : t.free);
  return (
    <>
    {undo}
    <div className="grid cart-grid">
      <div className="cart-lines">
        <LineList lines={lines} lang={lang} onRemove={remove} />
        {mirror && !sold.some((l) => products.find((p) => p.slug === l.slug)?.category === "bois") && <DressIt lang={lang} shape={shapeOf(mirror)} />}
      </div>
      <aside className="cart-sum">
        <dl>
          <div><dt>{t.subtotal}</dt><dd>{mad(sub, lang)}</dd></div>
          <div><dt>{t.delivery}</dt><dd className="muted">{near && beyond.length ? t.deliveryFrom(price(near.amount), price(Math.min(...beyond))) : t.quoted}</dd></div>
        </dl>
        {!!near?.large && <p className="sum-note" data-large={near.large}>{t.large(delivery.large.over, mad(near.large, lang))}</p>}
        {sold.some((l) => l.estimate) && <p className="sum-note">{t.estimateNote}</p>}
        {gone > 0 && <p className="form-error" role="status">{t.goneNote(gone)}</p>}
        {gone > 0 ? <Btn onClick={showGone}>{t.goneShow}</Btn> : <Btn href={`${home}/commande`}>{t.checkout}</Btn>}
        <Btn variant="text" href={`${home}/catalogue`}>{t.continue}</Btn>
      </aside>
    </div>
    </>
  );
}

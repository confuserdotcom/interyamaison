"use client";
import Link from "next/link";
import { Box, Check, Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { track } from "@vercel/analytics";
import type { Product } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import type { Locale } from "@/lib/site";
import { flyToCart } from "@/components/motion/flyToCart";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { cart } from "./cart";

/** size, finish, quantity and the two buttons: the decision, in one place */
export function BuyBox({ p, lang, whatsapp }: { p: Product; lang: Locale; whatsapp: string | null }) {
  const t = shopCopy[lang].product;
  const [variant, setVariant] = useState(p.variants[0].id);
  const [finish, setFinish] = useState(p.finishes?.[0]?.id);
  const [qty, setQty] = useState(1);
  const router = useRouter();
  const [added, setAdded] = useState(false);
  const v = p.variants.find((x) => x.id === variant)!;
  const f = p.finishes?.find((x) => x.id === finish);
  const unit = v.price + (f?.delta ?? 0);
  const total = usePriceCount(unit * qty);

  // "Order now" right after "Add" must not put the same piece in twice
  const lastAdded = useRef<string | null>(null);
  const key = `${variant}|${finish}|${qty}`;
  const add = () => {
    lastAdded.current = key;
    cart.add({
      kind: "product", slug: p.slug, variant, finish, title: `${p.name} — ${p.kind[lang]}`,
      detail: [v.label[lang], f?.label[lang]].filter(Boolean).join(", "), image: p.images[0]?.src,
      qty, unit, estimate: false, madeToOrder: p.madeToOrder, fragile: !!p.fragile,
    });
    track("add_to_cart", { slug: p.slug, value: unit * qty });
  };

  const onAdd = () => {
    const img = document.querySelector<HTMLImageElement>(".gal-track img");
    if (img) void flyToCart(img);
    add();
    setAdded(true);
    setTimeout(() => setAdded(false), 2200);
  };

  const wa = whatsapp ? `${whatsapp}${encodeURIComponent(` ${p.name} (${v.label[lang]}${f ? `, ${f.label[lang]}` : ""})`)}` : null;

  return (
    <div className="buybox">
      <p className="buy-price-wrap">
        <span className="sr-only" aria-live="polite">{mad(unit * qty, lang)}</span>
        <span className="buy-price" aria-hidden="true">{mad(total, lang)}</span>
        {qty > 1 && <small aria-hidden="true"> ({mad(unit, lang)} × {qty})</small>}
      </p>

      {p.variants.length > 1 && (
        <fieldset className="opt">
          <legend>{t.size}</legend>
          <div className="opt-row">
            {p.variants.map((x) => (
              <label key={x.id} className="opt-btn">
                <input type="radio" name="variant" checked={variant === x.id} onChange={() => setVariant(x.id)} />
                <span>{x.label[lang]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {p.finishes && (
        <fieldset className="opt">
          <legend>{t.finish} : <b>{f?.label[lang]}</b>{f?.delta ? ` (+${mad(f.delta, lang)})` : ""}</legend>
          <div className="opt-row">
            {p.finishes.map((x) => (
              <label key={x.id} className="swatch" title={x.label[lang]}>
                <input type="radio" name="finish" checked={finish === x.id} onChange={() => setFinish(x.id)} aria-label={x.label[lang]} />
                <span style={{ background: x.swatch }} />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="buy-row">
        <div className="qty" role="group" aria-label={t.qty}>
          <button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="−"><Minus aria-hidden="true" strokeWidth={1.25} /></button>
          <output>{qty}</output>
          <button type="button" onClick={() => setQty((n) => Math.min(20, n + 1))} aria-label="+"><Plus aria-hidden="true" strokeWidth={1.25} /></button>
        </div>
        <button type="button" className="btn btn-line buy-add" onClick={onAdd}>
          {added ? <><Check aria-hidden="true" strokeWidth={1.5} /> {t.added}</> : t.add}
        </button>
      </div>
      <button type="button" className="btn btn-big buy-now" onClick={() => { if (lastAdded.current !== key) add(); router.push(`/${lang}/commande`); }}>{t.buy}</button>

      <div className="buy-links">
        {p.config && (
          <Link className="quiet-link" href={`/${lang}/configurateur?${p.config.type === "mirror" ? p.config.query : `type=${p.config.type}&${p.config.query}`}&from=${p.slug}`}>
            <Box aria-hidden="true" strokeWidth={1.25} /> {t.view3d}
          </Link>
        )}
        {wa && <a className="quiet-link" href={wa}>{t.whatsapp}</a>}
      </div>
      <p className="buy-note">{p.madeToOrder ? t.madeToOrder : t.inStock} {t.lead(p.leadDays[0], p.leadDays[1])}.</p>
    </div>
  );
}

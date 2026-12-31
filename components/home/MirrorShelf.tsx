"use client";
import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { track } from "@vercel/analytics";
import Link from "@/components/site/Link";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { DressIt } from "@/components/boiserie/DressIt";
import { cart } from "@/components/shop/cart";
import { useDeal } from "@/components/shop/Deal";
import { Price } from "@/components/shop/Price";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { capture } from "@/lib/analytics/send";
import { type MirrorShape, shapeOf } from "@/lib/boiserie";
import { type Product, finishOf, productUrl } from "@/lib/shop/catalog";
import { defaultChoices } from "@/lib/shop/choices";
import { productLineText } from "@/lib/shop/lineText";
import { priceFor } from "@/lib/shop/pricing";
import { settle } from "@/lib/shop/rules";
import type { Locale } from "@/lib/site";

export type ShelfWords = { size: string; add: string; added: string; order: string; more: (name: string) => string };

/** Mirrors bought from the page itself: pick the size, add, order. The name opens the full page for finishes and details. */
export function MirrorShelf({ mirrors, lang, words: t }: { mirrors: Product[]; lang: Locale; words: Omit<ShelfWords, "more"> }) {
  const root = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [last, setLast] = useState<{ slug: string; shape: MirrorShape } | null>(null);
  return (
    <div ref={root} data-early="">
      <ul className="shelf">
        {mirrors.map((p) => <Card key={p.slug} p={p} lang={lang} t={t} added={last?.slug === p.slug} onAdd={() => setLast({ slug: p.slug, shape: shapeOf(p) })} />)}
      </ul>
      <div className="wrap shelf-next" role="status">
        {last && <><DressIt lang={lang} shape={last.shape} here /><Btn href={`/${lang}/commande`}>{t.order}</Btn></>}
      </div>
    </div>
  );
}

function Card({ p, lang, t, added, onAdd }: { p: Product; lang: Locale; t: Omit<ShelfWords, "more">; added: boolean; onAdd: () => void }) {
  const [size, setSize] = useState(p.variants[0].id);
  // the same rules as the product page: a size that refuses a choice moves that choice
  const c = settle(p, { size, finish: p.finishes?.[0]?.id, choices: defaultChoices(p) }, "size").configuration;
  const v = p.variants.find((x) => x.id === size)!;
  const { unit, was, promotion } = priceFor({ from: "product", product: p, variant: size, finish: c.finish, choices: c.choices }, undefined, useDeal());
  const photo = p.images[0];
  const lighting = photo?.src === "/catalog/pieces/miroir-rond-led-warm.jpg" ? "light-round"
    : photo?.src === "/catalog/pieces/miroir-capsule-led.jpg" ? "light-capsule" : "";
  const add = () => {
    cart.add({
      kind: "product", slug: p.slug, variant: size, finish: c.finish, ...(Object.keys(c.choices).length ? { choices: c.choices } : {}),
      ...productLineText(p, v, finishOf(p, c.finish), lang, c.choices), image: photo?.src,
      qty: 1, unit, ...(promotion ? { was, promo: promotion } : {}), estimate: false, madeToOrder: p.madeToOrder, fragile: !!p.fragile,
    });
    track("add_to_cart", { slug: p.slug, value: unit });
    capture({ name: "add_to_cart", props: { slug: p.slug, value: unit, via: "home" } });
    onAdd();
  };
  return (
    <li className="shelf-card" data-slug={p.slug}>
      <Link href={productUrl(lang, p.slug)} className="shelf-link" data-light-pair="">
        {photo && <Pic className={lighting} src={photo.src} alt={photo.alt[lang]} w={photo.w} h={photo.h} bg={photo.bg} sizes="(min-width:1025px) 25vw, 78vw" />}
        <h3>{p.name}</h3>
        <span className="shelf-kind">{p.kind[lang]}</span>
      </Link>
      <div className="shelf-buy">
        <fieldset>
          <legend className="sr-only">{t.size}, {p.name}</legend>
          {p.variants.map((x) => (
            <label key={x.id} className="cp-pick cp-pick--text"><input type="radio" name={`size-${p.slug}`} checked={size === x.id} onChange={() => setSize(x.id)} /><span>{x.label[lang]}</span></label>
          ))}
        </fieldset>
        <p className="shelf-price" aria-live="polite"><Price unit={unit} was={was} lang={lang} /></p>
        <button type="button" className="btn btn--secondary" onClick={add} aria-label={`${t.add}, ${p.name}`}>{added ? <><Check aria-hidden="true" strokeWidth={1.5} /> {t.added}</> : t.add}</button>
      </div>
    </li>
  );
}

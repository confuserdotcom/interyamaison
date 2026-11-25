import Link from "next/link";
import { ViewTransition } from "react";
import { Pic } from "@/components/site/Pic";
import { type Product, minPrice, productUrl } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import type { Locale } from "@/lib/site";

/** The product card of the catalogue and the home page: 4:5 photo, the second photo on hover, name, type and price. */
export function ProductCard({ p, lang, priority = false }: { p: Product; lang: Locale; priority?: boolean }) {
  const t = shopCopy[lang];
  const [a, b] = p.images;
  const sizes = "(min-width:1025px) 30vw, 50vw";
  return (
    <Link className="pcard" href={productUrl(lang, p.slug)} data-cursor="view">
      <span className="pcard-img" data-ripple>
        <ViewTransition name={`product-${p.slug}`} share="morph" default="none">
          <Pic src={a.src} alt={a.alt[lang]} w={a.w} h={a.h} sizes={sizes} priority={priority} />
        </ViewTransition>
        {b && <Pic className="pcard-b" src={b.src} alt="" w={b.w} h={b.h} sizes={sizes} />}
        {p.madeToOrder && <span className="pcard-tag">{lang === "fr" ? "Sur commande" : "Made to order"}</span>}
      </span>
      <h3 className="pcard-name">{p.name}</h3>
      <span className="pcard-meta">{p.kind[lang]} · {p.variants.length > 1 ? `${t.shop.from} ` : ""}{mad(minPrice(p), lang)}</span>
    </Link>
  );
}

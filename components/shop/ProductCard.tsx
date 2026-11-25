import Link from "next/link";
import { type CSSProperties, ViewTransition } from "react";
import { Pic } from "@/components/site/Pic";
import { type Product, minPrice, productUrl } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import type { Locale } from "@/lib/site";

/** The product card of the catalogue and the home page: 4:5 photo that wipes in, the room shot on hover, finish dots, name, type and price. */
export function ProductCard({ p, lang, priority = false, index = 0 }: { p: Product; lang: Locale; priority?: boolean; index?: number }) {
  const t = shopCopy[lang];
  const a = p.images[0];
  // on hover: the piece at home when the shot system made one, else the next photograph
  const b = p.images.find((im) => im.shot === "room") ?? p.images[1];
  const dots = (p.finishes ?? []).slice(0, 5);
  const sizes = "(min-width:1025px) 30vw, 50vw";
  return (
    <Link className="pcard" href={productUrl(lang, p.slug)} data-cursor="view" style={{ "--i": index % 4 } as CSSProperties}>
      <span className="pcard-img" data-ripple data-reveal="clip">
        <ViewTransition name={`product-${p.slug}`} share="morph" default="none">
          <Pic src={a.src} alt={a.alt[lang]} w={a.w} h={a.h} sizes={sizes} priority={priority} />
        </ViewTransition>
        {b && <Pic className="pcard-b" src={b.src} alt="" w={b.w} h={b.h} sizes={sizes} />}
        {p.madeToOrder && <span className="pcard-tag">{lang === "fr" ? "Sur commande" : "Made to order"}</span>}
      </span>
      <span className="pcard-row">
        <h3 className="pcard-name">{p.name}</h3>
        {dots.length > 1 && (
          <span className="pcard-dots" aria-label={dots.map((d) => d.label[lang]).join(", ")} role="img">
            {dots.map((d) => <i key={d.id} style={{ background: d.swatch }} />)}
          </span>
        )}
      </span>
      <span className="pcard-meta">{p.kind[lang]} · {p.variants.length > 1 ? `${t.shop.from} ` : ""}{mad(minPrice(p), lang)}</span>
    </Link>
  );
}

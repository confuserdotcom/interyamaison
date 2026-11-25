import Link from "next/link";
import { ArrowRight, BadgeCheck, CreditCard, PhoneCall, Ruler, Truck } from "lucide-react";
import { ViewTransition, type ReactNode } from "react";
import { Pic } from "@/components/site/Pic";
import { type Product, minPrice, productUrl } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import type { ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";

/** small uppercase label above a heading, like a magazine's section name */
export const Eyebrow = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <p className={`eyebrow ${className}`}>{children}</p>
);

/** a text link with a thin rule and an arrow: the site's quiet call to action */
export const ArrowLink = ({ href, children, className = "", onClick }: { href: string; children: ReactNode; className?: string; onClick?: () => void }) => (
  <Link className={`arrow-link ${className}`} href={href} onClick={onClick}>
    <span>{children}</span>
    <ArrowRight aria-hidden="true" strokeWidth={1.25} />
  </Link>
);

/** "MIRROR | ORGANIC" style title, as on the catalogue cards */
export const PieceTitle = ({ name, kind, as: Tag = "h3" }: { name: string; kind: string; as?: "h1" | "h2" | "h3" }) => (
  <Tag className="piece-title"><span>{name}</span><span className="bar" aria-hidden="true">|</span><span className="kind">{kind}</span></Tag>
);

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

/** what every buyer wants to know next to the button: price, delivery, payment, guarantee, callback */
export function TrustList({ lang, s, custom = false }: { lang: Locale; s: ShopSettings; custom?: boolean }) {
  const t = shopCopy[lang].trust;
  const items: [ReactNode, string][] = [
    [<Truck key="t" />, t.delivery],
    [<CreditCard key="c" />, custom ? t.deposit(Math.round(s.depositPct * 100)) : t.payment],
    [<BadgeCheck key="b" />, t.guarantee(s.promise.guaranteeYears)],
    [<PhoneCall key="p" />, t.callback(s.promise.callbackHours)],
    [<Ruler key="r" />, t.price],
  ];
  return (
    <ul className="trust">
      {items.map(([icon, text]) => (
        <li key={text}><span aria-hidden="true">{icon}</span>{text}</li>
      ))}
    </ul>
  );
}

export function Stars({ n, label }: { n: number; label: string }) {
  return (
    <span className="stars" role="img" aria-label={label}>
      {"★★★★★".slice(0, n)}<span aria-hidden="true" className="stars-off">{"★★★★★".slice(n)}</span>
    </span>
  );
}

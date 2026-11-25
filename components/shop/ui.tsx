import Link from "next/link";
import { ArrowRight, BadgeCheck, CreditCard, PhoneCall, Ruler, Truck } from "lucide-react";
import type { ReactNode } from "react";
import { shopCopy } from "@/lib/shop/copy";
import type { ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";

// the card lives on its own so pages that show it do not ship lucide (a client module) with it
export { ProductCard } from "./ProductCard";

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

/** what every buyer wants to know next to the button: price, delivery, payment, guarantee, callback */
export function TrustList({ lang, s, custom = false }: { lang: Locale; s: ShopSettings; custom?: boolean }) {
  const t = shopCopy[lang].trust;
  const items: [ReactNode, string][] = [
    [<Truck size={18} strokeWidth={1.25} key="t" />, t.delivery],
    [<CreditCard size={18} strokeWidth={1.25} key="c" />, custom ? t.deposit(Math.round(s.depositPct * 100)) : t.payment],
    [<BadgeCheck size={18} strokeWidth={1.25} key="b" />, t.guarantee(s.promise.guaranteeYears)],
    [<PhoneCall size={18} strokeWidth={1.25} key="p" />, t.callback(s.promise.callbackHours)],
    [<Ruler size={18} strokeWidth={1.25} key="r" />, t.price],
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

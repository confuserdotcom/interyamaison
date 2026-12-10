import Link from "next/link";

const PLACES = [
  // the one Orders list, filtered to the site (CON-82)
  { href: "/admin/orders?source=site", label: "Commandes du site" },
  { href: "/admin/requests?kind=lead", label: "Messages boutique" },
  { href: "/admin/produits", label: "Produits" },
  { href: "/admin/boutique", label: "Réglages boutique" },
  { href: "/admin/boutique/prix", label: "Prix" },
  { href: "/admin/boutique/promotions", label: "Promotions" },
  { href: "/admin/journal", label: "Journal" },
] as const;

/** the website's own places: checkout orders, leads, catalogue, settings, articles (quote-based orders live under Commandes) */
export function ShopNav({ here }: { here: (typeof PLACES)[number]["href"] }) {
  return (
    <nav aria-label="Site et boutique">
      <ul className="subnav">
        {PLACES.map((p) => (
          <li key={p.href}>
            <Link href={p.href} aria-current={p.href === here ? "page" : undefined}>{p.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

import Link from "next/link";

const PLACES = [
  { href: "/admin/commandes", label: "Commandes boutique" },
  { href: "/admin/demandes", label: "Demandes boutique" },
  { href: "/admin/produits", label: "Produits" },
  { href: "/admin/boutique", label: "Réglages boutique" },
] as const;

/** the web shop's own places: checkout orders, leads, catalogue, settings (quote-based orders live under Commandes) */
export function ShopNav({ here }: { here: (typeof PLACES)[number]["href"] }) {
  return (
    <nav aria-label="Boutique en ligne">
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

import Link from "next/link";

const TABS = [
  { k: "materials", href: "/admin/stock", label: "Matériaux" },
  { k: "count", href: "/admin/stock/inventaire", label: "Inventaire" },
  { k: "purchases", href: "/admin/stock/commandes", label: "Bons de commande" },
  { k: "suppliers", href: "/admin/stock/suppliers", label: "Fournisseurs" },
] as const;

/** materials, count, purchase orders and suppliers */
export function StockNav({ here }: { here: (typeof TABS)[number]["k"] }) {
  return (
    <nav aria-label="Stock">
      <ul className="row chips">
        {TABS.map((t) => (
          <li key={t.k}><Link className="chip" href={t.href} aria-current={here === t.k ? "page" : undefined} data-to={t.k}>{t.label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

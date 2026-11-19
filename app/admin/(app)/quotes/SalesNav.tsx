import Link from "next/link";

/** orders, quotes and the workshop board share one place in the menu; this switches between them */
export function SalesNav({ here }: { here: "orders" | "quotes" | "production" }) {
  const cur = (x: typeof here) => (here === x ? "page" : undefined);
  return (
    <nav aria-label="Ventes">
      <ul className="subnav">
        <li><Link href="/admin/orders" aria-current={cur("orders")}>Commandes</Link></li>
        <li><Link href="/admin/quotes" aria-current={cur("quotes")}>Devis</Link></li>
        <li><Link href="/admin/production" aria-current={cur("production")}>Atelier</Link></li>
      </ul>
    </nav>
  );
}

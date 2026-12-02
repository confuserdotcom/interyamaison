import Link from "next/link";

/** orders, quotes, the workshop board, deliveries and stock share one place in the menu; this switches between them */
export function SalesNav({ here }: { here: "orders" | "quotes" | "invoices" | "production" | "deliveries" | "stock" | "sav" }) {
  const cur = (x: typeof here) => (here === x ? "page" : undefined);
  return (
    <nav aria-label="Ventes">
      <ul className="subnav">
        <li><Link href="/admin/orders" aria-current={cur("orders")}>Commandes</Link></li>
        <li><Link href="/admin/quotes" aria-current={cur("quotes")}>Devis</Link></li>
        <li><Link href="/admin/invoices" aria-current={cur("invoices")}>Factures</Link></li>
        <li><Link href="/admin/production" aria-current={cur("production")}>Atelier</Link></li>
        <li><Link href="/admin/deliveries" aria-current={cur("deliveries")}>Livraisons</Link></li>
        <li><Link href="/admin/stock" aria-current={cur("stock")} data-to-stock>Stock</Link></li>
        <li><Link href="/admin/sav" aria-current={cur("sav")}>SAV</Link></li>
      </ul>
    </nav>
  );
}

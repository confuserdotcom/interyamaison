import Link from "next/link";

/** orders and quotes share one place in the menu; this switches between them */
export function SalesNav({ here }: { here: "orders" | "quotes" }) {
  return (
    <nav aria-label="Ventes">
      <ul className="subnav">
        <li><Link href="/admin/orders" aria-current={here === "orders" ? "page" : undefined}>Commandes</Link></li>
        <li><Link href="/admin/quotes" aria-current={here === "quotes" ? "page" : undefined}>Devis</Link></li>
      </ul>
    </nav>
  );
}

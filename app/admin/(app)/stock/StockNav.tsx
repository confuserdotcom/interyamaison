import Link from "next/link";

/** materials and suppliers */
export function StockNav({ here }: { here: "materials" | "suppliers" }) {
  return (
    <nav aria-label="Stock">
      <ul className="row chips">
        <li><Link className="chip" href="/admin/stock" aria-current={here === "materials" ? "page" : undefined}>Matériaux</Link></li>
        <li><Link className="chip" href="/admin/stock/suppliers" aria-current={here === "suppliers" ? "page" : undefined} data-to-suppliers>Fournisseurs</Link></li>
      </ul>
    </nav>
  );
}

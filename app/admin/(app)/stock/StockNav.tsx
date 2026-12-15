import Link from "next/link";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";

const TABS = [
  { k: "materials", href: "/admin/stock", label: fr("Matériaux") },
  { k: "count", href: "/admin/stock/inventaire", label: fr("Inventaire") },
  { k: "purchases", href: "/admin/stock/commandes", label: fr("Bons de commande") },
  { k: "suppliers", href: "/admin/stock/suppliers", label: fr("Fournisseurs") },
] as const;

/** materials, count, purchase orders and suppliers */
export async function StockNav({ here }: { here: (typeof TABS)[number]["k"] }) {
  const t = await adminT();
  return (
    <nav aria-label={t("Stock")}>
      <ul className="row chips">
        {TABS.map((tab) => (
          <li key={tab.k}><Link className="chip" href={tab.href} aria-current={here === tab.k ? "page" : undefined} data-to={tab.k}>{t(tab.label)}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

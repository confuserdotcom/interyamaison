import Link from "next/link";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

const TABS = [
  { k: "materials", href: "/admin/stock", label: fr("Matériaux") },
  { k: "count", href: "/admin/stock/inventaire", label: fr("Inventaire") },
  { k: "purchases", href: "/admin/stock/commandes", label: fr("Bons de commande") },
  { k: "suppliers", href: "/admin/stock/suppliers", label: fr("Fournisseurs"), cap: "purchasing.read" },
] as const satisfies { k: string; href: string; label: string; cap?: Cap }[];

/** materials, count, purchase orders, and suppliers for those who may open them */
export async function StockNav({ here, role }: { here: (typeof TABS)[number]["k"]; role: Role }) {
  const t = await adminT();
  return (
    <nav aria-label={t("Stock")}>
      <ul className="row chips">
        {TABS.filter((tab) => !("cap" in tab) || can(role, tab.cap)).map((tab) => (
          <li key={tab.k}><Link className="chip" href={tab.href} aria-current={here === tab.k ? "page" : undefined} data-to={tab.k}>{t(tab.label)}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

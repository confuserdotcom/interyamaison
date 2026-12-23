import Link from "next/link";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { type Cap, can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";

/** `caps`: any one of them opens the page, as each page asks for itself */
const TABS = [
  { k: "materials", href: "/admin/stock", label: fr("Matériaux"), caps: ["stock.read"] },
  { k: "count", href: "/admin/stock/inventaire", label: fr("Inventaire"), caps: ["stock.move"] },
  { k: "purchases", href: "/admin/stock/commandes", label: fr("Bons de commande"), caps: ["purchasing.read", "stock.move"] },
  { k: "suppliers", href: "/admin/stock/suppliers", label: fr("Fournisseurs"), caps: ["purchasing.read"] },
] as const satisfies readonly { k: string; href: string; label: string; caps: readonly Cap[] }[];

/** materials, count, purchase orders and suppliers: only those this person may open (CON-324) */
export async function StockNav({ here }: { here: (typeof TABS)[number]["k"] }) {
  const t = await adminT();
  const me = await requireCan("stock.read");
  return (
    <nav aria-label={t("Stock")}>
      <ul className="row chips">
        {TABS.filter((tab) => tab.caps.some((c) => can(me.role, c))).map((tab) => (
          <li key={tab.k}><Link className="chip" href={tab.href} aria-current={here === tab.k ? "page" : undefined} data-to={tab.k}>{t(tab.label)}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

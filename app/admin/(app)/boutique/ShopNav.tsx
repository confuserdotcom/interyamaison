import { SubNav } from "@/components/admin/ui";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";

const PLACES = [
  { href: "/admin/produits", label: fr("Produits") },
  { href: "/admin/boutique", label: fr("Boutique") },
  { href: "/admin/boutique/prix", label: fr("Tarifs") },
  { href: "/admin/boutique/promotions", label: fr("Promotions") },
] as const;

/** the Catalogue group's pages, as in the sidebar (ADR 0021); site orders and messages live in Commandes and the Boîte */
export async function ShopNav({ here }: { here: (typeof PLACES)[number]["href"] }) {
  const t = await adminT();
  return <SubNav label={t("Catalogue")} items={PLACES.map((p) => ({ ...p, label: t(p.label) }))} here={here} />;
}

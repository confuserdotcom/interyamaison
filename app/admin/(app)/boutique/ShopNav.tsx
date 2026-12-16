import { SubNav } from "@/components/admin/ui";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { SITE_ORDERS_HREF } from "@/lib/orders/list";

const PLACES = [
  // the one Orders list, filtered to the site (CON-82)
  { href: SITE_ORDERS_HREF, label: fr("Commandes du site") },
  { href: "/admin/requests?f=channel:lead,state:todo", label: fr("Messages boutique") },
  { href: "/admin/produits", label: fr("Produits") },
  { href: "/admin/boutique", label: fr("Réglages boutique") },
  { href: "/admin/boutique/prix", label: fr("Prix") },
  { href: "/admin/boutique/promotions", label: fr("Promotions") },
  { href: "/admin/journal", label: fr("Journal") },
] as const;

/** the website's own places: checkout orders, leads, catalogue, settings, articles (quote-based orders live under Commandes) */
export async function ShopNav({ here }: { here: (typeof PLACES)[number]["href"] }) {
  const t = await adminT();
  return <SubNav label={t("Site et boutique")} items={PLACES.map((p) => ({ ...p, label: t(p.label) }))} here={here} />;
}

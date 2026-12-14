import { SubNav } from "@/components/admin/ui";
import { SITE_ORDERS_HREF } from "@/lib/orders/list";

const PLACES = [
  // the one Orders list, filtered to the site (CON-82)
  { href: SITE_ORDERS_HREF, label: "Commandes du site" },
  { href: "/admin/requests?kind=lead", label: "Messages boutique" },
  { href: "/admin/produits", label: "Produits" },
  { href: "/admin/boutique", label: "Réglages boutique" },
  { href: "/admin/boutique/prix", label: "Prix" },
  { href: "/admin/boutique/promotions", label: "Promotions" },
  { href: "/admin/journal", label: "Journal" },
] as const;

/** the website's own places: checkout orders, leads, catalogue, settings, articles (quote-based orders live under Commandes) */
export function ShopNav({ here }: { here: (typeof PLACES)[number]["href"] }) {
  return <SubNav label="Site et boutique" items={[...PLACES]} here={here} />;
}

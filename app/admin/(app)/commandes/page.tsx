import { redirect } from "next/navigation";
import { requireCan } from "@/lib/auth/session";
import { legacyShopHref } from "@/lib/orders/list";

// The separate shop list is gone (CON-82): web orders live in the one Orders list, filtered
// to the site. Old links and bookmarks land there, on the matching stage. A web order's own
// page stays at /admin/commandes/<ref>.
export default async function LegacyShopOrders({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  await requireCan("sales.read");
  const { statut } = await searchParams;
  redirect(legacyShopHref(statut));
}

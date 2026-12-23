import { adminT } from "@/lib/admin/lang-server";
import { PageHeader } from "@/components/admin/ui";
import { can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import { CATEGORIES } from "@/lib/shop/catalog";
import { getProducts } from "@/lib/shop/data";
import type { Promotion } from "@/lib/shop/promotions";
import { rowToPromotion } from "@/lib/shop/promotionRows";
import { supabaseServer } from "@/lib/supabase/server";
import { ShopNav } from "../ShopNav";
import { type Cap, type Listed, type Results, PromotionsBoard } from "./PromotionsBoard";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Promotions") };
}

/**
 * Promotions (CON-80, ADR 0006). Owner and manager create, change and switch them; the accountant
 * reads them and their results. The owner alone moves the cap, below the database's 90 % ceiling.
 */
export default async function Promotions() {
  const t = await adminT();
  const me = await requireCan("catalogue.write", "reports.read");
  const sb = await supabaseServer();
  const [{ data: rows }, { data: limits }, results, products] = await Promise.all([
    sb.from("promotions").select("id, name, scope, categories, products, kind, value, starts_at, ends_at, code, active, version").order("starts_at", { ascending: false }).limit(300),
    sb.from("promotion_limits").select("max_percent, max_amount, version").eq("id", 1).maybeSingle(),
    sb.rpc("promotion_results"),
    getProducts(),
  ]);
  const list: Listed[] = (rows ?? []).flatMap((r) => {
    const p: Promotion | null = rowToPromotion(r);
    return p ? [{ ...p, version: r.version }] : [];
  });
  const byPromo: Results = Object.fromEntries((results.data ?? []).map((r) => [r.promotion_id, { orders: r.orders, pieces: r.pieces, salesC: Number(r.sales_c), discountC: Number(r.discount_c) }]));
  const cap: Cap = { maxPercent: Number(limits?.max_percent ?? 50), maxAmount: Number(limits?.max_amount ?? 500), version: limits?.version ?? 1 };

  return (
    <>
      <PageHeader title={t("Promotions")} crumbs={[{ label: t("Réglages boutique"), href: "/admin/boutique" }]} subtitle={t("Une remise sur tout, sur une famille, sur des produits choisis ou sur le sur-mesure. Elle s'affiche partout sur le site et s'applique à la commande.")} />
      <ShopNav here="/admin/boutique/promotions" />
      <PromotionsBoard
        // rendered on the server: the tabs and the badges agree with what the shop shows now
        now={new Date().toISOString()}
        list={list}
        results={byPromo}
        cap={cap}
        canWrite={can(me.role, "catalogue.write")}
        canCap={can(me.role, "company.manage")}
        categories={CATEGORIES.map((c) => ({ id: c.id, label: c.name.fr }))}
        products={products.filter((p) => p.active !== false).map((p) => ({ slug: p.slug, label: p.name, category: p.category })).sort((a, b) => a.label.localeCompare(b.label, "fr"))}
      />
    </>
  );
}

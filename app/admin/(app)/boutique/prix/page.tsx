import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { PageHeader } from "@/components/admin/ui";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import { priceExamples } from "@/lib/shop/rateExamples";
import { mergeDeep } from "@/lib/shop/settings";
import { supabaseServer } from "@/lib/supabase/server";
import { ShopNav } from "../ShopNav";
import { PriceEditor, type HistoryRow } from "./PriceEditor";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Prix") };
}

export default async function Prices() {
  const t = await adminT();
  await requireCan("catalogue.write");
  const sb = await supabaseServer();
  const { data } = await sb.from("shop_settings").select("data, version").eq("id", 1).maybeSingle();
  const rates = mergeDeep(DEFAULT_RATES, (data?.data as { rates?: unknown } | null)?.rates ?? {}) as Rates;
  const { data: sets } = await sb.from("shop_rate_sets").select("id, created_at, created_by, note, restored_from, shop_version")
    .order("created_at", { ascending: false }).limit(15);
  const ids = [...new Set((sets ?? []).map((s) => s.created_by).filter((x): x is string => !!x))];
  const { data: people } = ids.length ? await sb.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  const history: HistoryRow[] = (sets ?? []).map((s) => ({
    id: s.id, at: s.created_at, by: s.created_by ? (name.get(s.created_by) ?? "—") : "—", note: s.note, restored: !!s.restored_from,
  }));
  return (
    <>
      <PageHeader title={t("Prix")} crumbs={[{ label: t("Réglages boutique"), href: "/admin/boutique" }]} subtitle={t("Les prix estimés du configurateur 3D. Les prix fixes des produits se changent dans Produits.")} />
      <ShopNav here="/admin/boutique/prix" />
      {/* keyed by the settings version: after a publish the editor starts again from what is now live */}
      <PriceEditor key={data?.version ?? 1} live={rates} version={data?.version ?? 1} history={history} initialExamples={priceExamples(rates, rates)} />
    </>
  );
}

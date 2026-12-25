import { adminT } from "@/lib/admin/lang-server";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { type ProductValues, toValues } from "@/lib/admin/productForm";
import { requireCan } from "@/lib/auth/session";
import type { Product } from "@/lib/shop/catalog";
import { supabaseServer } from "@/lib/supabase/server";
import { ProductEditor } from "./ProductEditor";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Produit") };
}

const EMPTY: ProductValues = {
  slug: "", name: "", category: "miroirs", kind_fr: "", kind_en: "", collection_fr: "", collection_en: "", description_fr: "", description_en: "",
  materials: [], variants: [{ id: "", fr: "", en: "", price: "", dimsFr: "", dimsEn: "" }], finishes: [], options: [], rules: [], images: [], lead_min: "5", lead_max: "8",
  made_to_order: true, fragile: false, featured: false, active: true, rooms: [], position: "100", config_type: "", config_query: "",
};

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireCan("sales.read");
  const { slug } = await params;
  let id: string | undefined, version: number | undefined, initial = EMPTY;
  if (slug !== "nouveau") {
    const sb = await supabaseServer();
    const { data } = await sb.from("products").select("id, version, position, data").eq("slug", slug).maybeSingle();
    if (!data) return <AdminNotFound />;
    id = data.id; version = data.version;
    initial = toValues(data.data as unknown as Product, data.position);
  }
  // the key: from "new" to the product just made, or from one product to another, the page starts afresh
  return <ProductEditor key={id ?? "new"} id={id} version={version} initial={initial} isNew={!id} />;
}

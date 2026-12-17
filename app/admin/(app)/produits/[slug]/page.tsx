import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ProductValues, toValues } from "@/lib/admin/productForm";
import { requireCan } from "@/lib/auth/session";
import type { Product } from "@/lib/shop/catalog";
import { supabaseServer } from "@/lib/supabase/server";
import { ProductForm } from "./ProductForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Produit") };
}

const EMPTY: ProductValues = {
  slug: "", name: "", category: "miroirs", kind_fr: "", kind_en: "", collection_fr: "", collection_en: "", description_fr: "", description_en: "",
  materials: "", variants: "std | 60 × 90 cm | 60 × 90 cm | 1490 | 60 × 90 cm | 60 × 90 cm", finishes: "", options: "", rules: "", images: "", lead_min: "5", lead_max: "8",
  made_to_order: true, fragile: false, featured: false, active: true, rooms: [], position: "100", config_type: "", config_query: "",
};

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; photo?: string }> }) {
  const t = await adminT();
  await requireCan("sales.read");
  const { slug } = await params;
  const { ok } = await searchParams;
  let id: string | undefined, version: number | undefined, initial = EMPTY;
  if (slug !== "nouveau") {
    const sb = await supabaseServer();
    const { data } = await sb.from("products").select("id, version, position, data").eq("slug", slug).maybeSingle();
    if (!data) notFound();
    id = data.id; version = data.version;
    initial = toValues(data.data as unknown as Product, data.position);
  }
  return (
    <>
      <header className="page-head">
        <div>
          <p className="meta row"><Link className="link" href="/admin/produits">{t("Produits")}</Link></p>
          <h1>{id ? initial.name : t("Nouveau produit")}</h1>
          {id && <p className="meta"><a className="link inline-flex min-h-11 items-center" href={`/fr/produit/${slug}`} target="_blank" rel="noopener">{t("Voir la fiche sur le site")}</a></p>}
        </div>
      </header>
      <ProductForm id={id} version={version} initial={initial} ok={ok === "1"} />
    </>
  );
}

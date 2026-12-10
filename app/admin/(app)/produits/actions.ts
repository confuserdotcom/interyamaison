"use server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { type ProductValues, formToValues, parseProduct } from "@/lib/admin/productForm";
import { requireCan } from "@/lib/auth/session";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { supabaseServer } from "@/lib/supabase/server";

export type ProductState = { seq: number; values?: ProductValues; errors?: Record<string, string>; error?: string; ok?: string };

export async function saveProduct(prev: ProductState, form: FormData): Promise<ProductState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const values = formToValues(form);
  const id = String(form.get("id") ?? "");
  const version = Number(form.get("version") ?? 0);
  const r = parseProduct(values);
  if (!r.ok) return { seq, values, errors: r.errors, error: "Corrigez les champs signalés." };
  const sb = await supabaseServer();
  const row = { slug: r.product.slug, category: r.product.category, position: r.position, active: r.product.active !== false, featured: !!r.product.featured, data: r.product as never };
  const q = id
    ? sb.from("products").update(row).eq("id", id).eq("version", version).select("id").maybeSingle()
    : sb.from("products").insert(row).select("id").maybeSingle();
  const { data, error } = await q;
  if (error) return { seq, values, error: error.code === "23505" ? "Cette adresse (slug) existe déjà." : `Enregistrement impossible : ${error.message}` };
  if (!data) return { seq, values, error: "Modifié entre-temps par quelqu'un d'autre. Rechargez la page." };
  updateTag("shop");
  revalidatePath("/admin/produits");
  if (!id) redirect(`/admin/produits/${r.product.slug}?ok=1`);
  return { seq, values, ok: "Enregistré. La fiche est à jour sur le site." };
}

/** copies the built-in test catalogue into the database, so the team can edit it */
export async function importSeed() {
  await requireCan("catalogue.write");
  const sb = await supabaseServer();
  const rows = SEED_PRODUCTS.map((p, i) => ({ slug: p.slug, category: p.category, position: (i + 1) * 10, active: true, featured: !!p.featured, data: p as never }));
  await sb.from("products").upsert(rows, { onConflict: "slug", ignoreDuplicates: true });
  updateTag("shop");
  revalidatePath("/admin/produits");
}

/** puts a product on the site or takes it off; answers what happened for the toast (CON-75) */
export async function setProductOnline(id: string, active: boolean): Promise<{ ok?: true; error?: string }> {
  await requireCan("catalogue.write");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Produit inconnu." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("products").update({ active }).eq("id", id).select("id");
  if (error) return { error: `Modification impossible : ${error.message}` };
  if (!data?.length) return { error: "Produit introuvable. Rechargez la page." };
  updateTag("shop");
  revalidatePath("/admin/produits");
  return { ok: true };
}

/** stores a product photo in the public bucket and answers its address */
export async function uploadProductPhoto(form: FormData): Promise<{ url?: string; error?: string }> {
  await requireCan("catalogue.write");
  const file = form.get("file");
  if (!(file instanceof File) || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) return { error: "JPG, PNG ou WebP, 10 Mo au plus." };
  const sb = await supabaseServer();
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from("products").upload(path, file, { contentType: file.type });
  if (error) return { error: `Envoi impossible : ${error.message}` };
  return { url: sb.storage.from("products").getPublicUrl(path).data.publicUrl };
}

"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { type ProductValues, formToValues, parseProduct } from "@/lib/admin/productForm";
import { requireCan } from "@/lib/auth/session";
import { type Product, SEED_PRODUCTS } from "@/lib/shop/catalog";
import { hashedName } from "@/lib/shop/images";
import { supabaseServer } from "@/lib/supabase/server";

export type ProductState = { seq: number; values?: ProductValues; errors?: Record<string, string>; error?: string; ok?: string };

export async function saveProduct(prev: ProductState, form: FormData): Promise<ProductState> {
  await requireCan("catalogue.write");
  const seq = prev.seq + 1;
  const values = formToValues(form);
  const id = String(form.get("id") ?? "");
  const version = Number(form.get("version") ?? 0);
  const r = parseProduct(values);
  if (!r.ok) return { seq, values, errors: r.errors, error: fr("Corrigez les champs signalés.") };
  const sb = await supabaseServer();
  // pictures waiting in the contact sheet are not in the form: keep them (ADR 0013)
  let product: Product = r.product;
  if (id) {
    const { data: cur } = await sb.from("products").select("data").eq("id", id).eq("version", version).maybeSingle();
    const proposed = (cur?.data as unknown as Product | undefined)?.proposed;
    if (proposed?.length) product = { ...product, proposed };
  }
  const row = { slug: product.slug, category: product.category, position: r.position, active: product.active !== false, featured: !!product.featured, data: product as never };
  const q = id
    ? sb.from("products").update(row).eq("id", id).eq("version", version).select("id").maybeSingle()
    : sb.from("products").insert(row).select("id").maybeSingle();
  const { data, error } = await q;
  if (error) console.error("saveProduct", error.message);
  if (error) return { seq, values, error: error.code === "23505" ? fr("Cette adresse (slug) existe déjà.") : fr("Enregistrement impossible. Réessayez.") };
  if (!data) return { seq, values, error: fr("Modifié entre-temps par quelqu'un d'autre. Rechargez la page.") };
  updateTag("shop");
  revalidatePath("/admin/produits");
  if (!id) redirect(`/admin/produits/${r.product.slug}?ok=1`);
  return { seq, values, ok: fr("Enregistré. La fiche est à jour sur le site.") };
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
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: fr("Produit inconnu.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("products").update({ active }).eq("id", id).select("id");
  if (error) { console.error("setOnline", error.message); return { error: fr("Modification impossible. Réessayez.") }; }
  if (!data?.length) return { error: fr("Produit introuvable. Rechargez la page.") };
  updateTag("shop");
  revalidatePath("/admin/produits");
  return { ok: true };
}

/**
 * Stores a product photo in the public bucket under a name made from its content (ADR 0013):
 * `<slug>/photo-<hash12>.<ext>`. A new file never replaces one an order or a page already shows,
 * so the file can be cached for a year. Answers its address, sha256 and size for the picture record.
 */
export async function uploadProductPhoto(form: FormData): Promise<{ url?: string; sha256?: string; bytes?: number; error?: string }> {
  await requireCan("catalogue.write");
  const file = form.get("file");
  if (!(file instanceof File) || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) return { error: fr("JPG, PNG ou WebP, 10 Mo au plus.") };
  const slug = String(form.get("slug") ?? "");
  const sb = await supabaseServer();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  // a product not saved yet may have no valid slug: its photos wait in nouveau/
  const path = `${/^[a-z0-9-]{2,80}$/.test(slug) ? slug : "nouveau"}/${hashedName("photo", sha256, ext)}`;
  // same name means same bytes: a file already there is this one (the bucket allows insert, not update)
  const { error } = await sb.storage.from("products").upload(path, bytes, { contentType: file.type, cacheControl: "31536000" });
  if (error && !/exists|duplicate/i.test(error.message)) { console.error("uploadPhoto", error.message); return { error: fr("Envoi impossible. Réessayez.") }; }
  return { url: sb.storage.from("products").getPublicUrl(path).data.publicUrl, sha256, bytes: bytes.byteLength };
}

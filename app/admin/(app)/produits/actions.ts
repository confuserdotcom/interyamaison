"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath, updateTag } from "next/cache";
import { type ProductValues, parseProduct, toValues } from "@/lib/admin/productForm";
import { productInput } from "@/lib/admin/productInput";
import { requireCan } from "@/lib/auth/session";
import { type Product, SEED_PRODUCTS } from "@/lib/shop/catalog";
import { hashedName } from "@/lib/shop/images";
import { type PriceChange, changesKey, priceChanges } from "@/lib/shop/priceChanges";
import { supabaseServer } from "@/lib/supabase/server";

export type ProductReply =
  | { ok: true; slug: string; version: number; values: ProductValues }
  /** nothing was saved: these prices would change, and `key` names exactly this list */
  | { ok: false; confirm: { key: string; changes: PriceChange[] } }
  | { ok: false; error: string; errors?: Record<string, string> };

const STALE = fr("Quelqu’un d’autre a modifié ce produit entre-temps. Rien n’a été enregistré : rechargez la page pour repartir de sa version.");

/**
 * Saves the product page. A change that moves a price is not saved until the person has seen that
 * exact list, before and after: the browser sends back the list's key, and the server makes the list
 * again from what is stored now (CON-170).
 */
export async function saveProduct(sent: { id?: string; version?: number; values: ProductValues; confirmed?: string }): Promise<ProductReply> {
  await requireCan("catalogue.write");
  const input = productInput.safeParse(sent);
  if (!input.success) return { ok: false, error: fr("Page périmée. Rechargez-la.") };
  const { id, version, values, confirmed } = input.data;
  const r = parseProduct({ ...values, slug: values.slug.trim().toLowerCase() });
  if (!r.ok) return { ok: false, errors: r.errors, error: fr("Corrigez les champs signalés.") };
  const sb = await supabaseServer();
  let product: Product = r.product;
  if (id) {
    const { data: cur, error } = await sb.from("products").select("data").eq("id", id).eq("version", version ?? 0).maybeSingle();
    if (error) { console.error("saveProduct read", error.message); return { ok: false, error: fr("Enregistrement impossible. Réessayez.") }; }
    if (!cur) return { ok: false, error: STALE };
    const stored = cur.data as unknown as Product;
    const changes = priceChanges(stored, product);
    const key = changesKey(changes);
    if (changes.length && confirmed !== key) return { ok: false, confirm: { key, changes } };
    // pictures waiting in the contact sheet are not on the page: keep them (ADR 0013)
    if (stored.proposed?.length) product = { ...product, proposed: stored.proposed };
  }
  const row = { slug: product.slug, category: product.category, position: r.position, active: product.active !== false, featured: !!product.featured, data: product as never };
  // the version again: someone may have saved since the read above
  const q = id
    ? sb.from("products").update(row).eq("id", id).eq("version", version ?? 0).select("version").maybeSingle()
    : sb.from("products").insert(row).select("version").maybeSingle();
  const { data, error } = await q;
  if (error) console.error("saveProduct", error.message);
  if (error?.code === "23505") return { ok: false, errors: { slug: fr("Cette adresse existe déjà.") }, error: fr("Corrigez les champs signalés.") };
  if (error) return { ok: false, error: fr("Enregistrement impossible. Réessayez.") };
  if (!data) return { ok: false, error: STALE };
  updateTag("shop");
  revalidatePath("/admin/produits");
  return { ok: true, slug: product.slug, version: data.version, values: toValues(product, r.position) };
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

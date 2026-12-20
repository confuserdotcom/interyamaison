"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath, updateTag } from "next/cache";
import { saveProduct as saveProductCommand } from "@/lib/admin/commands/catalogue/saveProduct";
import { setProductOnline as setProductOnlineCommand } from "@/lib/admin/commands/catalogue/setProductOnline";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import type { ProductValues } from "@/lib/admin/productForm";
import { requireCan } from "@/lib/auth/session";
import { SEED_PRODUCTS } from "@/lib/shop/catalog";
import { hashedName } from "@/lib/shop/images";
import type { PriceChange } from "@/lib/shop/priceChanges";
import { supabaseServer } from "@/lib/supabase/server";

export type ProductReply =
  | { ok: true; slug: string; version: number; values: ProductValues }
  /** nothing was saved: these prices would change, and `key` names exactly this list */
  | { ok: false; confirm: { key: string; changes: PriceChange[] } }
  | { ok: false; error: string; errors?: Record<string, string> };

/** Saves the product page through the `catalogue.save_product` command (CON-328); the rules live there. */
export async function saveProduct(sent: { id?: string; version?: number; values: ProductValues; confirmed?: string }): Promise<ProductReply> {
  await requireCan("catalogue.write");
  const o = await execute(saveProductCommand, sent, await commandCtx());
  if (o.ok) return { ok: true, ...o.value };
  if ("confirm" in o) return { ok: false, confirm: o.confirm };
  if ("invalid" in o && o.fields) return { ok: false, error: o.invalid, errors: o.fields };
  return { ok: false, error: screenMessage(o) };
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
  const o = await execute(setProductOnlineCommand, { id, active }, await commandCtx());
  return o.ok ? { ok: true } : { error: screenMessage(o, fr("Produit inconnu.")) };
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

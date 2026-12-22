import { fr } from "@/lib/admin/i18n/core";
import { type ProductValues, parseProduct, toValues } from "@/lib/admin/productForm";
import { productInput } from "@/lib/admin/productInput";
import type { Product } from "@/lib/shop/catalog";
import { type PriceChange, changesKey, priceChanges } from "@/lib/shop/priceChanges";
import { command } from "../types";

export const STALE_PRODUCT = fr("Quelqu’un d’autre a modifié ce produit entre-temps. Rien n’a été enregistré : rechargez la page pour repartir de sa version.");
const FAILED = fr("Enregistrement impossible. Réessayez.");

/**
 * Saves a whole product (the product page). A change that moves a price is not saved until the person
 * has seen that exact list, before and after: they send back the list's key, and the list is made again
 * from what is stored now (CON-170). Rung "tap": one save can move prices and put the product online
 * (D1); smaller commands for text and photos alone come with CON-329.
 */
export const saveProduct = command<
  { id?: string; version?: number; values: ProductValues; confirmed?: string },
  { slug: string; version: number; values: ProductValues },
  { key: string; changes: PriceChange[] }
>({
  name: "catalogue.save_product",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Enregistrer un produit", en: "Save a product" },
  input: productInput,
  async run(ctx, { id, version, values, confirmed }) {
    const r = parseProduct({ ...values, slug: values.slug.trim().toLowerCase() });
    if (!r.ok) return { ok: false, invalid: fr("Corrigez les champs signalés."), fields: r.errors };
    let product: Product = r.product;
    if (id) {
      const { data: cur, error } = await ctx.sb.from("products").select("data").eq("id", id).eq("version", version ?? 0).maybeSingle();
      if (error) { console.error("saveProduct read", error.message); return { ok: false, failed: FAILED }; }
      if (!cur) return { ok: false, conflict: STALE_PRODUCT };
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
      ? ctx.sb.from("products").update(row).eq("id", id).eq("version", version ?? 0).select("version").maybeSingle()
      : ctx.sb.from("products").insert(row).select("version").maybeSingle();
    const { data, error } = await q;
    if (error) console.error("saveProduct", error.message);
    if (error?.code === "23505") return { ok: false, invalid: fr("Corrigez les champs signalés."), fields: { slug: fr("Cette adresse existe déjà.") } };
    if (error) return { ok: false, failed: FAILED };
    if (!data) return { ok: false, conflict: STALE_PRODUCT };
    ctx.refresh.tag("shop");
    ctx.refresh.path("/admin/produits");
    return { ok: true, value: { slug: product.slug, version: data.version, values: toValues(product, r.position) } };
  },
});

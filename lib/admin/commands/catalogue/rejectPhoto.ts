import { fr } from "@/lib/admin/i18n/core";
import { isOwnPhotoUrl } from "@/lib/admin/photoApprove";
import type { Product } from "@/lib/shop/catalog";
import { command } from "../types";
import { PHOTO_MARK, photoInput } from "./approvePhoto";

/**
 * Removes a proposed picture from Storage, and from the product's proposed and live pictures.
 * Rung "tap": the file is deleted, so it cannot be undone (D1).
 */
export const rejectPhoto = command<{ slug: string; url: string }, { slug: string; url: string }>({
  name: "catalogue.reject_photo",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Retirer une photo proposée", en: "Remove a proposed photo" },
  input: photoInput,
  async run(ctx, { slug, url }) {
    if (!isOwnPhotoUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL, slug)) return { ok: false, invalid: fr("Cette image ne vient pas du dossier de ce produit.") };
    const { data: row } = await ctx.sb.from("products").select("id, version, data").eq("slug", slug).maybeSingle();
    if (row) {
      const p = row.data as unknown as Product;
      const live = p.images.some((i) => i.src === url), waiting = !!p.proposed?.some((x) => x.src === url);
      if (live || waiting) {
        const images = p.images.filter((i) => i.src !== url);
        if (!images.length) return { ok: false, invalid: fr("C’est la seule photo du produit : publiez-en une autre d’abord.") };
        const proposed = p.proposed?.filter((x) => x.src !== url);
        const next: Product = { ...p, images, ...(proposed?.length ? { proposed } : { proposed: undefined }) };
        const { data: saved } = await ctx.sb.from("products").update({ data: JSON.parse(JSON.stringify(next)) }).eq("id", row.id).eq("version", row.version).select("id").maybeSingle();
        if (!saved) return { ok: false, conflict: fr("Le produit a été modifié entre-temps. Rechargez la planche.") };
        if (live) ctx.refresh.tag("shop");
      }
    }
    const { error } = await ctx.sb.storage.from("products").remove([url.split(PHOTO_MARK)[1]]);
    if (error) { console.error("rejectPhoto remove", error.message); return { ok: false, failed: fr("Suppression impossible. Réessayez.") }; }
    ctx.refresh.path("/admin/produits/studio");
    return { ok: true, value: { slug, url } };
  },
});

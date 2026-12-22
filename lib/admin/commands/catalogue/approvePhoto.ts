import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { approvedImage, isOwnPhotoUrl, isShot, withApproved } from "@/lib/admin/photoApprove";
import type { Img, Product } from "@/lib/shop/catalog";
import { checkImages, readPictureName } from "@/lib/shop/images";
import { command } from "../types";

export const PHOTO_MARK = "/storage/v1/object/public/products/";
export const photoInput = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,80}$/), url: z.string().max(2000) });
const size = (n: number | undefined, d: number) => { const r = Math.round(n ?? NaN); return r >= 100 && r <= 8000 ? r : d; };

type Input = z.infer<typeof photoInput> & { w?: number; h?: number };

/**
 * Puts a proposed picture live (eng D5, D9; ADR 0013): the picture must sit in the product's own
 * Storage folder. A picture from a render batch takes what it shows from the product's `proposed`
 * list, read here from the database, never from the caller. The product must still pass
 * checkImages with it, and the row is updated only if nobody changed it since it was read.
 * Rung "tap": it publishes (D1).
 */
export const approvePhoto = command<Input, { slug: string; url: string }>({
  name: "catalogue.approve_photo",
  cap: "catalogue.write",
  rung: "tap",
  label: { fr: "Publier une photo proposée sur la fiche produit", en: "Publish a proposed photo on the product page" },
  input: photoInput.extend({ w: z.number().optional(), h: z.number().optional() }),
  async run(ctx, { slug, url, w, h }) {
    if (!isOwnPhotoUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL, slug)) return { ok: false, invalid: fr("Cette image ne vient pas du dossier de ce produit.") };
    const name = readPictureName(url.split(PHOTO_MARK)[1].slice(slug.length + 1));
    if (!name || !isShot(name.shot)) return { ok: false, invalid: fr("Type de photo inconnu.") };
    const { data: row, error } = await ctx.sb.from("products").select("id, version, data").eq("slug", slug).maybeSingle();
    if (error) { console.error("approvePhoto read", error.message); return { ok: false, failed: fr("Lecture impossible. Réessayez.") }; }
    if (!row) return { ok: false, invalid: fr("Produit absent de la base : importez d’abord le catalogue (Produits → Importer).") };
    const p = row.data as unknown as Product;

    let img: Img;
    if (name.hash) {
      const prop = p.proposed?.find((x) => x.src === url);
      if (!prop) return { ok: false, invalid: fr("Cette photo n’est pas proposée pour ce produit : relancez l’import du lot.") };
      img = approvedImage(p, url, prop.w, prop.h, prop.shot, prop.shows, { source: prop.source, sha256: prop.sha256, bytes: prop.bytes, bg: prop.bg });
    } else {
      // a picture of the photo script: <shot>[-<finish>].jpg, its size as the browser measured it
      img = approvedImage(p, url, size(w, 1200), size(h, 1500), name.shot, name.finish ? { finish: name.finish } : {});
    }
    const images = withApproved(p.images, img);
    const problems = checkImages({ ...p, images });
    if (problems.length) return { ok: false, invalid: problems.join(" ") };
    const proposed = p.proposed?.filter((x) => x.src !== url);
    const next: Product = { ...p, images, ...(proposed?.length ? { proposed } : { proposed: undefined }) };
    const { data: saved, error: e2 } = await ctx.sb.from("products").update({ data: JSON.parse(JSON.stringify(next)) }).eq("id", row.id).eq("version", row.version).select("id").maybeSingle();
    if (e2) { console.error("approvePhoto save", e2.message); return { ok: false, failed: fr("Enregistrement impossible. Réessayez.") }; }
    if (!saved) return { ok: false, conflict: fr("Le produit a été modifié entre-temps. Rechargez la planche.") };
    ctx.refresh.tag("shop");
    ctx.refresh.path("/admin/produits/studio");
    return { ok: true, value: { slug, url } };
  },
});

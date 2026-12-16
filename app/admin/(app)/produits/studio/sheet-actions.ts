"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath, updateTag } from "next/cache";
import { approvedImage, isOwnPhotoUrl, isShot, withApproved } from "@/lib/admin/photoApprove";
import { requireCan } from "@/lib/auth/session";
import type { Img, Product } from "@/lib/shop/catalog";
import { checkImages, readPictureName } from "@/lib/shop/images";
import { supabaseServer } from "@/lib/supabase/server";

export type SheetResult = { ok?: string; error?: string };

const field = (f: FormData, k: string) => String(f.get(k) ?? "");
const MARK = "/storage/v1/object/public/products/";

/**
 * Puts a proposed picture live (eng D5, D9; ADR 0013): managers only; the picture must sit in the
 * product's own Storage folder. A picture from a render batch takes what it shows from the
 * product's `proposed` list, read here from the database, never from the browser. The product must
 * still pass checkImages with it, and the row is updated only if nobody changed it since it was read.
 */
export async function approvePhoto(form: FormData): Promise<SheetResult> {
  await requireCan("catalogue.write");
  const slug = field(form, "slug"), url = field(form, "url");
  const size = (k: string, d: number) => { const n = Math.round(Number(field(form, k))); return n >= 100 && n <= 8000 ? n : d; };
  if (!isOwnPhotoUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL, slug)) return { error: fr("Cette image ne vient pas du dossier de ce produit.") };
  const name = readPictureName(url.split(MARK)[1].slice(slug.length + 1));
  if (!name || !isShot(name.shot)) return { error: fr("Type de photo inconnu.") };
  const sb = await supabaseServer();
  const { data: row, error } = await sb.from("products").select("id, version, data").eq("slug", slug).maybeSingle();
  if (error) { console.error("approvePhoto read", error.message); return { error: fr("Lecture impossible. Réessayez.") }; }
  if (!row) return { error: fr("Produit absent de la base : importez d’abord le catalogue (Produits → Importer).") };
  const p = row.data as unknown as Product;

  let img: Img;
  if (name.hash) {
    const prop = p.proposed?.find((x) => x.src === url);
    if (!prop) return { error: fr("Cette photo n’est pas proposée pour ce produit : relancez l’import du lot.") };
    img = approvedImage(p, url, prop.w, prop.h, prop.shot, prop.shows, { source: prop.source, sha256: prop.sha256, bytes: prop.bytes, bg: prop.bg });
  } else {
    // a picture of the photo script: <shot>[-<finish>].jpg, its size as the browser measured it
    img = approvedImage(p, url, size("w", 1200), size("h", 1500), name.shot, name.finish ? { finish: name.finish } : {});
  }
  const images = withApproved(p.images, img);
  const problems = checkImages({ ...p, images });
  if (problems.length) return { error: problems.join(" ") };
  const proposed = p.proposed?.filter((x) => x.src !== url);
  const next: Product = { ...p, images, ...(proposed?.length ? { proposed } : { proposed: undefined }) };
  const { data: saved, error: e2 } = await sb.from("products").update({ data: JSON.parse(JSON.stringify(next)) }).eq("id", row.id).eq("version", row.version).select("id").maybeSingle();
  if (e2) { console.error("approvePhoto save", e2.message); return { error: fr("Enregistrement impossible. Réessayez.") }; }
  if (!saved) return { error: fr("Le produit a été modifié entre-temps. Rechargez la planche.") };
  updateTag("shop");
  revalidatePath("/admin/produits/studio");
  return { ok: fr("Photo publiée sur la fiche produit.") };
}

/** removes a proposed picture from Storage, and from the product's proposed and live pictures */
export async function rejectPhoto(form: FormData): Promise<SheetResult> {
  await requireCan("catalogue.write");
  const slug = field(form, "slug"), url = field(form, "url");
  if (!isOwnPhotoUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL, slug)) return { error: fr("Cette image ne vient pas du dossier de ce produit.") };
  const sb = await supabaseServer();
  const { data: row } = await sb.from("products").select("id, version, data").eq("slug", slug).maybeSingle();
  if (row) {
    const p = row.data as unknown as Product;
    const live = p.images.some((i) => i.src === url), waiting = !!p.proposed?.some((x) => x.src === url);
    if (live || waiting) {
      const images = p.images.filter((i) => i.src !== url);
      if (!images.length) return { error: fr("C’est la seule photo du produit : publiez-en une autre d’abord.") };
      const proposed = p.proposed?.filter((x) => x.src !== url);
      const next: Product = { ...p, images, ...(proposed?.length ? { proposed } : { proposed: undefined }) };
      const { data: saved } = await sb.from("products").update({ data: JSON.parse(JSON.stringify(next)) }).eq("id", row.id).eq("version", row.version).select("id").maybeSingle();
      if (!saved) return { error: fr("Le produit a été modifié entre-temps. Rechargez la planche.") };
      if (live) updateTag("shop");
    }
  }
  const { error } = await sb.storage.from("products").remove([url.split(MARK)[1]]);
  if (error) { console.error("rejectPhoto remove", error.message); return { error: fr("Suppression impossible. Réessayez.") }; }
  revalidatePath("/admin/produits/studio");
  return { ok: fr("Photo retirée.") };
}

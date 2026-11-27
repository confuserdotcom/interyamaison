"use server";
import { revalidatePath, updateTag } from "next/cache";
import { approvedImage, isOwnPhotoUrl, isShot, withApproved } from "@/lib/admin/photoApprove";
import { requireCan } from "@/lib/auth/session";
import type { Product } from "@/lib/shop/catalog";
import { supabaseServer } from "@/lib/supabase/server";

export type SheetResult = { ok?: string; error?: string };

const field = (f: FormData, k: string) => String(f.get(k) ?? "");

/**
 * Puts a generated picture live (eng D5, D9): managers only; the picture must sit in the
 * product's own Storage folder; the product row is updated only if nobody changed it between
 * this read and this write (version check).
 */
export async function approvePhoto(form: FormData): Promise<SheetResult> {
  await requireCan("catalogue.write");
  const slug = field(form, "slug"), url = field(form, "url"), shot = field(form, "shot"), finish = field(form, "finish") || undefined;
  const size = (k: string, d: number) => { const n = Math.round(Number(field(form, k))); return n >= 100 && n <= 8000 ? n : d; };
  const w = size("w", 1200), h = size("h", 1500);
  if (!isShot(shot)) return { error: "Type de photo inconnu." };
  if (!isOwnPhotoUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL, slug)) return { error: "Cette image ne vient pas du dossier de ce produit." };
  const sb = await supabaseServer();
  const { data: row, error } = await sb.from("products").select("id, version, data").eq("slug", slug).maybeSingle();
  if (error) return { error: `Lecture impossible : ${error.message}` };
  if (!row) return { error: "Produit absent de la base : importez d’abord le catalogue (Produits → Importer)." };
  const p = row.data as unknown as Product;
  const images = withApproved(p.images, approvedImage(p, url, w, h, shot, finish));
  const { data: saved, error: e2 } = await sb.from("products").update({ data: { ...p, images } as never }).eq("id", row.id).eq("version", row.version).select("id").maybeSingle();
  if (e2) return { error: `Enregistrement impossible : ${e2.message}` };
  if (!saved) return { error: "Le produit a été modifié entre-temps. Rechargez la planche." };
  updateTag("shop");
  revalidatePath("/admin/produits/studio");
  return { ok: "Photo publiée sur la fiche produit." };
}

/** removes a proposed picture from Storage (and from the product, if it was live) */
export async function rejectPhoto(form: FormData): Promise<SheetResult> {
  await requireCan("catalogue.write");
  const slug = field(form, "slug"), url = field(form, "url");
  if (!isOwnPhotoUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL, slug)) return { error: "Cette image ne vient pas du dossier de ce produit." };
  const sb = await supabaseServer();
  const { data: row } = await sb.from("products").select("id, version, data").eq("slug", slug).maybeSingle();
  if (row) {
    const p = row.data as unknown as Product;
    if (p.images.some((i) => i.src === url)) {
      const images = p.images.filter((i) => i.src !== url);
      if (!images.length) return { error: "C’est la seule photo du produit : publiez-en une autre d’abord." };
      const { data: saved } = await sb.from("products").update({ data: { ...p, images } as never }).eq("id", row.id).eq("version", row.version).select("id").maybeSingle();
      if (!saved) return { error: "Le produit a été modifié entre-temps. Rechargez la planche." };
      updateTag("shop");
    }
  }
  const path = url.split("/storage/v1/object/public/products/")[1];
  const { error } = await sb.storage.from("products").remove([path]);
  if (error) return { error: `Suppression impossible : ${error.message}` };
  revalidatePath("/admin/produits/studio");
  return { ok: "Photo retirée." };
}

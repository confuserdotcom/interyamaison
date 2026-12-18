"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath, updateTag } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { caption } from "@/lib/gallery/words";
import { putCopy } from "@/lib/gallery/publish";
import { removePublicPhotos } from "@/lib/server/privileged/gallery";
import { formatMAD } from "@/lib/money";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMBER = /^C-\d{4}-\d{4,}$/;

/** the gallery's own refusals, then the common ones */
function say(e: { message?: string; code?: string }): string {
  switch (e.message) {
    case "no_consent": return fr("Le client n'a pas encore dit oui pour le site.");
    case "not_delivered": return fr("Seule une commande livrée peut aller dans « Nos réalisations ».");
    case "already_published": return fr("Cette photo est déjà sur le site.");
    case "bad_photo": return fr("La copie pour le site n'est pas arrivée. Réessayez.");
    case "bad_answer": return fr("Choisissez oui ou non.");
  }
  return refusal(e, formatMAD);
}

function after(number: string) {
  updateTag("gallery");
  if (NUMBER.test(number)) revalidatePath(`/admin/orders/${number}`);
}

/** what the client said about showing photos of their piece on the site */
export async function setGalleryOk(orderId: string, ok: boolean, number: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (typeof orderId !== "string" || !UUID.test(orderId) || typeof ok !== "boolean") return { error: fr("Cette commande n'existe plus.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("set_gallery_ok", { p_order: orderId, p_ok: ok });
  if (error) return { error: say(error) };
  await removePublicPhotos(data ?? []);
  after(number);
  return {};
}

/** a clean copy of the photo goes on the site, with its captions */
export async function publishPhoto(photoId: string, captionFr: string, captionEn: string, number: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (typeof photoId !== "string" || !UUID.test(photoId)) return { error: fr("Cette photo n'existe plus.") };
  const sb = await supabaseServer();
  // read through the team's own rights first: the service key below only ever touches this file
  const { data: ph } = await sb.from("order_photos").select("id, path, orders!inner(status, gallery_ok)").eq("id", photoId).maybeSingle();
  if (!ph) return { error: fr("Cette photo n'existe plus.") };
  const o = ph.orders as unknown as { status: string; gallery_ok: boolean | null };
  if (o.status !== "delivered" && o.status !== "done") return { error: say({ message: "not_delivered" }) };
  if (o.gallery_ok !== true) return { error: say({ message: "no_consent" }) };
  const copy = await putCopy(ph.path);
  if (!copy) return { error: fr("La photo n'a pas pu être préparée pour le site. Réessayez.") };
  const { error } = await sb.rpc("publish_gallery_photo", {
    p_photo: ph.id, p_path: copy.path, p_width: copy.width, p_height: copy.height,
    p_caption_fr: caption(captionFr) as string, p_caption_en: caption(captionEn) as string,

  });
  if (error) {
    await removePublicPhotos([copy.path]);
    return { error: say(error) };
  }
  after(number);
  return {};
}

/** takes one photo off the site */
export async function unpublishPhoto(photoId: string, number: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (typeof photoId !== "string" || !UUID.test(photoId)) return { error: fr("Cette photo n'existe plus.") };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("unpublish_gallery_photo", { p_photo: photoId });
  if (error) return { error: say(error) };
  if (data) await removePublicPhotos([data]);
  after(number);
  return {};
}

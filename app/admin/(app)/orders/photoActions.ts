"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { photoPath } from "@/lib/production/photos";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { isStep } from "@/lib/production/steps";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** the order, as this person may see it */
async function order(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("orders").select("id, number, status").eq("id", id).maybeSingle();
  return data ? { sb, o: data } : null;
}

/** step 1: a one-time upload link for a new photo of this order */
export async function startPhoto(orderId: string): Promise<{ error?: string; url?: string; path?: string }> {
  await requireCan("production.work");
  const x = await order(orderId);
  if (!x) return { error: fr("Cette commande n'existe plus.") };
  if (x.o.status === "cancelled") return { error: refusal({ message: "order_cancelled" }, formatMAD) };
  const path = photoPath(x.o.id);
  const link = await uploadLink(path);
  if (!link) return { error: fr("L'envoi de photos n'est pas disponible pour le moment. Réessayez plus tard.") };
  return { url: link.url, path };
}

/** step 2: the uploaded photo joins the order (the database checks the file is really there) */
export async function savePhoto(orderId: string, path: string, step: string | null): Promise<{ error?: string }> {
  await requireCan("production.work");
  const x = await order(orderId);
  if (!x) return { error: fr("Cette commande n'existe plus.") };
  const { error } = await x.sb.rpc("add_order_photo", {
    p_order: x.o.id, p_path: String(path ?? ""), p_item: null as unknown as string, p_step: (isStep(step) ? step : null) as never,
  });
  if (error) return { error: error.message === "bad_photo" ? fr("La photo n'est pas arrivée. Réessayez.") : refusal(error, formatMAD) };
  revalidatePath(`/admin/orders/${x.o.number}`);
  return {};
}

/** hide a photo from the client's link, or show it again */
export async function showPhoto(photoId: string, shown: boolean, number: string): Promise<{ error?: string }> {
  await requireCan("production.work");
  if (typeof photoId !== "string" || !UUID.test(photoId) || typeof shown !== "boolean") return { error: fr("Cette photo n'existe plus.") };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("show_order_photo", { p_photo: photoId, p_shown: shown });
  if (error) return { error: refusal(error, formatMAD) };
  if (/^C-\d{4}-\d{4,}$/.test(number)) revalidatePath(`/admin/orders/${number}`);
  return {};
}

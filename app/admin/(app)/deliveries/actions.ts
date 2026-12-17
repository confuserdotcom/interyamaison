"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireCan } from "@/lib/auth/session";
import { parseDelivery } from "@/lib/deliveries/plan";
import { formatMAD } from "@/lib/money";
import { photoPath, signaturePath } from "@/lib/production/photos";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";
import { sendStageUpdate } from "@/lib/track/send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMBER = /^C-\d{4}-\d{4,}$/;

const refresh = (number?: string) => {
  if (number && NUMBER.test(number)) revalidatePath(`/admin/orders/${number}`);
  revalidatePath("/admin/deliveries");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/production");
  revalidatePath("/admin");
};

export type DeliveryState = { seq: number; ok?: string; error?: string };

/** plan a delivery, or change one not yet delivered */
export async function saveDelivery(_: DeliveryState, f: FormData): Promise<DeliveryState> {
  await requireCan("deliveries.write");
  const seq = Number(f.get("seq") ?? 0) + 1;
  const id = String(f.get("id") ?? ""), order = String(f.get("order") ?? ""), number = String(f.get("number") ?? "");
  if ((id && !UUID.test(id)) || (!id && !UUID.test(order))) return { seq, error: fr("Cette commande n'existe plus.") };
  const r = parseDelivery((k) => f.get(k), f.getAll("items"));
  if ("error" in r) return { seq, error: r.error };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("save_delivery", {
    p_id: (id || null) as string, p_version: Number(f.get("version") ?? 0), p_order: (id ? null : order) as string, p: r.p,
  });
  if (error) return { seq, error: refusal(error, formatMAD, error.details, await adminT()) };
  refresh(number);
  return { seq, ok: id ? fr("Livraison modifiée.") : fr("Livraison prévue.") };
}

/** on its way, delivered (with or without a signature) or cancelled; the order and the client follow */
export async function moveDelivery(id: string, to: "out" | "delivered" | "cancelled", sign?: { by: string; path: string } | null): Promise<{ error?: string; moved?: string }> {
  await requireCan("deliveries.write");
  if (typeof id !== "string" || !UUID.test(id) || !["out", "delivered", "cancelled"].includes(to)) return { error: fr("Cette livraison n'existe plus.") };
  const by = typeof sign?.by === "string" ? sign.by.trim().slice(0, 80) : "";
  const path = typeof sign?.path === "string" ? sign.path : null;
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("delivery_step", {
    p_id: id, p_to: to, p_signed_by: (to === "delivered" && path ? by || null : null) as string, p_signature: (to === "delivered" ? path : null) as string,
  });
  if (error || !data) return { error: refusal(error, formatMAD) };
  const r = data as { number: string; from: string; to: string };
  refresh(r.number);
  if (r.from !== r.to) {
    after(() => sendStageUpdate(r.number, r.to));
    return { moved: r.to };
  }
  return {};
}

/** the delivery, as this person may see it */
async function delivery(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("deliveries").select("id, order_id, status, orders(number)").eq("id", id).maybeSingle();
  return data ? { sb, d: data } : null;
}

/** a one-time upload link for the client's signature (PNG) or an arrival photo (JPEG) */
export async function startUpload(deliveryId: string, kind: "signature" | "photo"): Promise<{ error?: string; url?: string; path?: string }> {
  await requireCan("deliveries.write");
  const x = await delivery(deliveryId);
  if (!x) return { error: fr("Cette livraison n'existe plus.") };
  if (x.d.status === "cancelled" || (kind === "signature" && x.d.status === "delivered")) return { error: refusal({ message: kind === "signature" ? "bad_move" : "delivery_closed" }, formatMAD) };
  const path = kind === "signature" ? signaturePath(x.d.order_id) : photoPath(x.d.order_id);
  const link = await uploadLink(path);
  if (!link) return { error: fr("L'envoi n'est pas disponible pour le moment. Réessayez plus tard.") };
  return { url: link.url, path };
}

/** the uploaded arrival photo joins the delivery and the order's photos */
export async function saveDeliveryPhoto(deliveryId: string, path: string): Promise<{ error?: string }> {
  await requireCan("deliveries.write");
  const x = await delivery(deliveryId);
  if (!x) return { error: fr("Cette livraison n'existe plus.") };
  const { error } = await x.sb.rpc("add_delivery_photo", { p_delivery: x.d.id, p_path: String(path ?? "") });
  if (error) return { error: error.message === "bad_photo" ? fr("La photo n'est pas arrivée. Réessayez.") :
 refusal(error, formatMAD) };
  refresh(x.d.orders?.number);
  return {};
}

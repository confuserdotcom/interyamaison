"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { moveDelivery as moveCmd, saveDelivery as saveCmd } from "@/lib/admin/commands/deliveries/deliveries";
import { execute } from "@/lib/admin/commands/execute";
import { screenMessage } from "@/lib/admin/commands/screen";
import { spoken } from "@/lib/admin/commands/spoken";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";
import { photoPath, signaturePath } from "@/lib/production/photos";
import { uploadLink } from "@/lib/server/privileged/workFiles";
import { refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";

/*
 * Planning and moving a delivery run deliveries.save and deliveries.move (CON-331). The signature
 * and the arrival photo are files, so their two actions stay here.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMBER = /^C-\d{4}-\d{4,}$/;

export type DeliveryState = { seq: number; ok?: string; error?: string };

/** plan a delivery, or change one not yet delivered; the message comes back in the person's language */
export async function saveDelivery(_: DeliveryState, f: FormData): Promise<DeliveryState> {
  await requireCan("deliveries.write");
  const seq = Number(f.get("seq") ?? 0) + 1;
  const s = (k: string) => String(f.get(k) ?? "");
  const id = s("id") || undefined, number = s("number");
  const o = await execute(saveCmd, {
    id, version: Number(f.get("version") ?? 0), order: id ? undefined : s("order"), number: NUMBER.test(number) ? number : undefined,
    mode: s("mode"), plannedOn: s("planned_on"), slot: s("slot"), address: s("address"), city: s("city"), driver: s("driver_id"),
    install: f.get("install") === "on", courier: s("courier"), tracking: s("tracking"), trackingUrl: s("tracking_url"),
    fee: s("fee"), cod: s("cod"), note: s("note"), items: f.getAll("items"),
  }, await commandCtx());
  if (o.ok) return { seq, ok: o.value.created ? fr("Livraison prévue.") : fr("Livraison modifiée.") };
  const noMode = "malformed" in o && o.malformed.some((m) => m.startsWith("mode"));
  return { seq, error: await spoken(o, noMode ? fr("Choisissez la camionnette ou un coursier.") : fr("Cette commande n'existe plus.")) };
}

/** on its way, delivered (with or without a signature) or cancelled; the order and the client follow */
export async function moveDelivery(id: string, to: "out" | "delivered" | "cancelled", sign?: { by: string; path: string } | null): Promise<{ error?: string; moved?: string }> {
  await requireCan("deliveries.write");
  const signature = sign ? { by: String(sign.by ?? "").trim().slice(0, 80), path: sign.path } : undefined;
  const o = await execute(moveCmd, { id, to, signature }, await commandCtx());
  if (!o.ok) return { error: screenMessage(o, fr("Cette livraison n'existe plus.")) };
  return o.value.moved ? { moved: o.value.moved } : {};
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
  if (error) return { error: error.message === "bad_photo" ? fr("La photo n'est pas arrivée. Réessayez.") : refusal(error, formatMAD) };
  if (x.d.orders) revalidatePath(`/admin/orders/${x.d.orders.number}`);
  for (const p of ["/admin/deliveries", "/admin/orders", "/admin/production", "/admin"]) revalidatePath(p);
  return {};
}

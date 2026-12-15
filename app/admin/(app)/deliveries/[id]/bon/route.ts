import { adminT } from "@/lib/admin/lang-server";
import type { T } from "@/lib/admin/i18n";
import { formatPhone } from "@/lib/admin/phone";
import { formatDateTime, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { SLOT_LABEL, isSlot } from "@/lib/deliveries/plan";
import { type DeliveryNoteData, deliveryNotePdf } from "@/lib/pdf/delivery";
import { BUCKET } from "@/lib/production/photos";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const missing = (t: T) => new Response(t("Livraison introuvable."), { status: 404 });

/** the delivery note (bon de livraison): printed and taped to the parcel, or shown to the client */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireCan("deliveries.read");
  const t = await adminT();
  const { id } = await params;
  if (!UUID.test(id)) return missing(t);
  const sb = await supabaseServer();
  const { data: d } = await sb.from("deliveries")
    .select("*, delivery_items(item_id), orders(id, number, clients(name, phone, city))").eq("id", id).maybeSingle();
  if (!d?.orders?.clients || d.status === "cancelled") return missing(t);
  const o = d.orders, c = o.clients!;
  const ids = d.delivery_items.map((x) => x.item_id);
  const [{ data: items }, { data: money }, b] = await Promise.all([
    sb.from("order_items").select("id, kind, label, qty").eq("order_id", o.id).order("position"),
    sb.from("order_list").select("left_c").eq("id", o.id).single(),
    getBusiness(),
  ]);
  // the mirrors in this delivery; with none picked (an order typed with no mirror line), everything that isn't a fee
  const lines = (items ?? []).filter((i) => (ids.length ? ids.includes(i.id) : i.kind !== "delivery" && i.kind !== "install"));
  let png: Buffer | null = null;
  if (d.signature_path) {
    const { data } = await supabaseService().storage.from(BUCKET).download(d.signature_path);
    png = data ? Buffer.from(await data.arrayBuffer()) : null;
  }
  const note: DeliveryNoteData = {
    number: o.number, issuedOn: todayLocal(), mode: d.mode, plannedOn: d.planned_on,
    slot: isSlot(d.slot) ? SLOT_LABEL[d.slot] : null, install: d.install, courier: d.courier, tracking: d.tracking,
    collect_c: d.mode === "courier" ? d.cod_c : Math.max(0, money?.left_c ?? 0),
    client: { name: c.name, phone: c.phone ? formatPhone(c.phone) : null, address: d.address, city: d.city ?? c.city },
    items: lines.map((i) => ({ label: i.label, qty: i.qty })),
    atelier: { name: b.name, city: b.city, phones: b.phones },
    signed: d.status === "delivered" && d.delivered_at && (d.signature_path || d.signed_by)
      ? { by: d.signed_by, at: formatDateTime(d.delivered_at), png } : null,
  };
  const data = await deliveryNotePdf(note);
  const save = new URL(req.url).searchParams.has("telecharger");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${save ? "attachment" : "inline"}; filename="Bon-de-livraison-${o.number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

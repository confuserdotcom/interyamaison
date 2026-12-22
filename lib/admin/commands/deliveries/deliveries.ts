import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { MODES, type Mode, parseDelivery } from "@/lib/deliveries/plan";
import { sendStageUpdate } from "@/lib/track/send";
import { refusedBy } from "../said";
import { type Ctx, command } from "../types";

/* One delivery of an order, by our van or a courier (CON-331). Several at once: orders.plan_deliveries. */

function refresh(ctx: Ctx, number?: string) {
  if (number) ctx.refresh.path(`/admin/orders/${number}`);
  ctx.refresh.path("/admin/deliveries");
  ctx.refresh.path("/admin/orders");
  ctx.refresh.path("/admin/production");
  ctx.refresh.path("/admin");
}

export type SaveDeliveryInput = {
  id?: string; version?: number; order?: string; number?: string; mode: Mode;
  plannedOn?: string; slot?: string; address?: string; city?: string; driver?: string; install?: boolean;
  courier?: string; tracking?: string; trackingUrl?: string; fee?: string; cod?: string; note?: string; items?: string[];
};

/** what a change writes, by mode: a field left out would be wiped, so all of them must be there */
const WRITTEN = {
  van: ["version", "plannedOn", "slot", "address", "city", "driver", "install", "note", "items"],
  courier: ["version", "plannedOn", "address", "city", "courier", "tracking", "trackingUrl", "fee", "cod", "note", "items"],
} as const satisfies Record<Mode, readonly (keyof SaveDeliveryInput)[]>;

const text = z.string().max(1000).optional();

/**
 * A delivery planned (`order`), or changed while it has not arrived (`id`, with every field of its
 * mode). No `items` on a new one takes every piece still to deliver. Planning tells the client
 * nothing: they hear when it leaves. Rung "undo": it can be changed again or cancelled.
 */
export const saveDelivery = command<SaveDeliveryInput, { id: string; created: boolean }>({
  name: "deliveries.save",
  cap: "deliveries.write",
  rung: "undo",
  label: { fr: "Prévoir ou modifier une livraison", en: "Plan or change a delivery" },
  input: z.object({
    id: z.uuid().optional(), version: z.number().int().nonnegative().optional(), order: z.uuid().optional(),
    number: z.string().regex(/^C-\d{4}-\d{4,}$/).optional(), mode: z.enum(MODES),
    plannedOn: text, slot: text, address: text, city: text, driver: text, install: z.boolean().optional(),
    courier: text, tracking: text, trackingUrl: text, fee: text, cod: text, note: text, items: z.array(z.uuid()).max(100).optional(),
  }).refine((i) => !!i.id !== !!i.order, { path: ["order"] })
    .refine((i) => !i.id || WRITTEN[i.mode].every((k) => i[k] !== undefined), { path: ["id"] }),
  async run(ctx, i) {
    const form: Record<string, unknown> = {
      mode: i.mode, planned_on: i.plannedOn, slot: i.slot, address: i.address, city: i.city, driver_id: i.driver, install: i.install ? "on" : "",
      courier: i.courier, tracking: i.tracking, tracking_url: i.trackingUrl, fee: i.fee, cod: i.cod, note: i.note,
    };
    const r = parseDelivery((k) => form[k], i.items ?? []);
    if ("error" in r) return { ok: false, invalid: r.error };
    const { data, error } = await ctx.sb.rpc("save_delivery", {
      p_id: (i.id ?? null) as string, p_version: i.version ?? 0, p_order: (i.order ?? null) as string, p: r.p,
    });
    if (error || !data) return refusedBy(error);
    refresh(ctx, i.number);
    return { ok: true, value: { id: data, created: !i.id } };
  },
});

const MOVES = ["out", "delivered", "cancelled"] as const;
type Move = (typeof MOVES)[number];
export type MoveDeliveryInput = { id: string; to: Move; signature?: { by: string; path: string } };

const GONE = fr("Cette livraison n'existe plus.");

/** the order's statuses from which each move can also move the order, as in delivery_step() */
const ORDER_FOLLOWS: Record<Move, readonly string[]> = {
  out: ["confirmed", "in_production", "ready"],
  delivered: ["confirmed", "in_production", "ready", "out_for_delivery"],
  cancelled: ["out_for_delivery"],
};

/**
 * On its way, delivered (with or without a signature) or cancelled. The order can follow and the
 * client is told of its new stage, so this `sends`; a parcel paid on delivery also records the money
 * the courier holds. The database decides where the order goes; the preview says that it may move.
 */
export const moveDelivery = command<MoveDeliveryInput, { number: string; moved: string | null }>({
  name: "deliveries.move",
  cap: "deliveries.write",
  rung: "tap",
  sends: true,
  label: { fr: "Noter une livraison partie, arrivée ou annulée", en: "Mark a delivery as out, delivered or cancelled" },
  input: z.object({ id: z.uuid(), to: z.enum(MOVES), signature: z.object({ by: z.string().max(80), path: z.string().max(300) }).optional() }),
  async preview(ctx, { id, to }) {
    const { data: d, error } = await ctx.sb.from("deliveries").select("status, mode, cod_c, orders(number, status)").eq("id", id).maybeSingle();
    if (error) return refusedBy(error);
    if (!d?.orders) return { ok: false, conflict: GONE };
    if (d.status !== "planned" && (d.status !== "out" || to === "out")) return refusedBy({ message: "bad_move" });
    if (to !== "cancelled" && d.orders.status === "cancelled") return refusedBy({ message: "order_cancelled" });
    if (to !== "cancelled" && d.orders.status === "on_hold") return refusedBy({ message: "order_on_hold" });
    return {
      ok: true,
      value: {
        order: d.orders.number, mode: d.mode, from: d.status, to, orderMayMove: ORDER_FOLLOWS[to].includes(d.orders.status), tellsClientIfMoved: true,
        ...(to === "delivered" && d.cod_c > 0 && { heldByCourier: d.cod_c }),
      },
    };
  },
  async run(ctx, { id, to, signature }) {
    const signed = to === "delivered" ? signature : undefined;
    const { data, error } = await ctx.sb.rpc("delivery_step", {
      p_id: id, p_to: to, p_signed_by: (signed?.by.trim() || null) as string, p_signature: (signed?.path ?? null) as string,
    });
    if (error || !data) return refusedBy(error);
    const r = data as { number: string; from: string; to: string };
    refresh(ctx, r.number);
    if (r.from === r.to) return { ok: true, value: { number: r.number, moved: null } };
    ctx.after(() => sendStageUpdate(r.number, r.to));
    return { ok: true, value: { number: r.number, moved: r.to } };
  },
});

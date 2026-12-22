import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { cmiConfig } from "@/lib/payments/cmi";
import { PAY_KIND, PAY_METHOD, type PayKind, type PayMethod } from "@/lib/quotes/labels";
import { SITE_URL } from "@/lib/site";
import { invalidField, refusedBy } from "../said";
import { type Ctx, command } from "../types";
import { ORDER_GONE, amountOf, loadOrder, orderRefused, refreshOrder } from "./shared";

/*
 * Money on an atelier order. Every one is rung "tap" (D1): a payment noted, a cash payment back at
 * the atelier, a payment struck out, a card link made or closed. Cap payments.write.
 */

const DAY = z.iso.date();
const KINDS = Object.keys(PAY_KIND) as [PayKind, ...PayKind[]];
/** card payments come only through CMI, never typed by hand */
const METHODS = (Object.keys(PAY_METHOD) as PayMethod[]).filter((m) => m !== "cmi") as [PayMethod, ...PayMethod[]];

export const recordPayment = command<
  { id: string; kind: PayKind; method: PayMethod; amount: string; receivedOn: string; note?: string },
  { number: string; amount: number; kind: PayKind; method: PayMethod }
>({
  name: "orders.record_payment",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Noter un paiement sur une commande", en: "Record a payment on an order" },
  input: z.object({ id: z.uuid(), kind: z.enum(KINDS), method: z.enum(METHODS), amount: z.string().max(20), receivedOn: DAY, note: z.string().max(500).optional() }),
  async run(ctx, { id, kind, method, amount: typed, receivedOn, note }) {
    const amount = amountOf(typed);
    if (!amount) return invalidField("amount", fr("Le montant n'est pas valable (par exemple 1 200 ou 1 200,50)."));
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    const { error } = await ctx.sb.rpc("record_payment", {
      p_order: o.id, p_kind: kind, p_method: method, p_amount: amount, p_on: receivedOn, p_note: note?.trim() || (null as unknown as string),
    });
    if (error) return orderRefused(ctx, error, o.id);
    refreshOrder(ctx, o);
    return { ok: true, value: { number: o.number, amount, kind, method } };
  },
});

/** a payment row with what to refresh: an atelier order, or a web order (CON-52) that may have none yet */
async function loadPayment(ctx: Ctx, id: string) {
  const { data } = await ctx.sb.from("payments").select("id, orders(id, number, client_id), shop_orders(ref)").eq("id", id).maybeSingle();
  if (!data || (!data.orders && !data.shop_orders)) return null;
  return {
    id: data.id,
    refresh: () => {
      if (data.orders) refreshOrder(ctx, data.orders);
      if (data.shop_orders) ctx.refresh.path(`/admin/commandes/${data.shop_orders.ref}`);
    },
  };
}
const PAYMENT_GONE = fr("Ce paiement n'existe plus.");

/** cash on delivery: the courier brought the money to the atelier on this day */
export const courierPaid = command<{ payment: string; on: string }, { payment: string }>({
  name: "orders.courier_paid",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Noter que l'argent du coursier est arrivé", en: "Record the courier's cash as received" },
  input: z.object({ payment: z.uuid(), on: DAY }),
  async run(ctx, { payment, on }) {
    const p = await loadPayment(ctx, payment);
    if (!p) return { ok: false, conflict: PAYMENT_GONE };
    const { error } = await ctx.sb.rpc("courier_paid", { p_payment: p.id, p_on: on });
    if (error) return refusedBy(error);
    p.refresh();
    return { ok: true, value: { payment: p.id } };
  },
});

/** a payment noted by mistake, struck out with the reason; it stays in the history */
export const voidPayment = command<{ payment: string; reason: string }, { payment: string }>({
  name: "orders.void_payment",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Barrer un paiement noté par erreur", en: "Strike out a payment recorded by mistake" },
  input: z.object({ payment: z.uuid(), reason: z.string().max(500) }),
  async run(ctx, { payment, reason }) {
    const p = await loadPayment(ctx, payment);
    if (!p) return { ok: false, conflict: PAYMENT_GONE };
    const { error } = await ctx.sb.rpc("void_payment", { p_payment: p.id, p_reason: reason.trim() });
    if (error) return refusedBy(error);
    p.refresh();
    return { ok: true, value: { payment: p.id } };
  },
});

/**
 * A card payment link (CMI) for the deposit, the balance or another amount, open `days` days; an
 * older open link closes. The link is given back for the person to send: nothing goes to the client here.
 */
export const createPayLink = command<{ id: string; kind: "deposit" | "balance" | "other"; amount: string; days?: number }, { url: string; amount: number }>({
  name: "orders.create_pay_link",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Créer un lien de paiement par carte", en: "Create a card payment link" },
  input: z.object({ id: z.uuid(), kind: z.enum(["deposit", "balance", "other"]), amount: z.string().max(20), days: z.number().int().min(1).max(60).optional() }),
  async run(ctx, { id, kind, amount: typed, days }) {
    if (!cmiConfig()) return { ok: false, invalid: fr("Le paiement par carte n'est pas encore branché sur ce site.") };
    const amount = amountOf(typed);
    if (!amount) return invalidField("amount", fr("Le montant n'est pas valable (par exemple 1 200 ou 1 200,50)."));
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    const { data: token, error } = await ctx.sb.rpc("create_payment_link", { p_order: o.id, p_kind: kind, p_amount: amount, p_days: days ?? 7 });
    if (error) return refusedBy(error);
    if (!token) return { ok: false, failed: fr("Le lien n'a pas été créé. Réessayez.") };
    refreshOrder(ctx, o);
    return { ok: true, value: { url: `${SITE_URL}/payer/${token}`, amount } };
  },
});

export const cancelPayLink = command<{ link: string }, { link: string }>({
  name: "orders.cancel_pay_link",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Annuler un lien de paiement", en: "Cancel a payment link" },
  input: z.object({ link: z.uuid() }),
  async run(ctx, { link }) {
    const { data: l } = await ctx.sb.from("payment_links").select("id, orders(number, client_id)").eq("id", link).maybeSingle();
    if (!l?.orders) return { ok: false, conflict: fr("Ce lien n'existe plus.") };
    const { error } = await ctx.sb.rpc("cancel_payment_link", { p_link: l.id });
    if (error) return refusedBy(error);
    refreshOrder(ctx, l.orders);
    return { ok: true, value: { link: l.id } };
  },
});

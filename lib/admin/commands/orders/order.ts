import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { DEPOSIT_OUTCOME, type OrderStatus, isOrderStep } from "@/lib/quotes/labels";
import { sendStageUpdate } from "@/lib/track/send";
import { invalidField, refusedBy } from "../said";
import { type Ctx, type Outcome, command } from "../types";
import { ORDER_GONE, type LoadedOrder, amountOf, loadOrder, orderRefused, orderStale, refreshOrder } from "./shared";

/** delivered then done is one stage for the client: one e-mail */
const stage = (s: string) => (s === "done" ? "delivered" : s);

type StepInput = { id: string; version: number; status: string };

/** the move as it would happen: refused, nothing to do, or a change and whether the client hears of it */
async function planStep(ctx: Ctx, { id, version, status }: StepInput, onStale: (o: LoadedOrder) => void = () => {}): Promise<Outcome<{ o: LoadedOrder; same: boolean; tells: string | null }>> {
  const o = await loadOrder(ctx, id);
  if (!o) return { ok: false, conflict: ORDER_GONE };
  if (o.status === "cancelled") return refusedBy({ message: "order_cancelled" });
  if (o.version !== version) { onStale(o); return orderStale(ctx, o.id); }
  const same = status === o.status;
  return { ok: true, value: { o, same, tells: !same && stage(status) !== stage(o.status) ? stage(status) : null } };
}

/**
 * The order's step (CON-183). `version` is the one the person saw: someone else's change is never
 * overwritten, the conflict says who. A new stage for the client is e-mailed to them after the
 * answer, so this `sends`; the preview says whether it would. The promised date stays.
 */
export const moveOrderStep = command<StepInput, { number: string; status: string; told: string | null }>({
  name: "orders.move_step",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Faire passer une commande à une autre étape", en: "Move an order to another step" },
  input: z.object({ id: z.uuid(), version: z.number().int().nonnegative(), status: z.string().refine(isOrderStep) }),
  async preview(ctx, input) {
    const p = await planStep(ctx, input);
    return p.ok ? { ok: true, value: { order: p.value.o.number, from: p.value.o.status, to: input.status, tellsClient: p.value.tells } } : p;
  },
  async run(ctx, input) {
    // a stale page is refreshed so it shows the other person's choice; a preview refreshes nothing
    const p = await planStep(ctx, input, (o) => refreshOrder(ctx, o));
    if (!p.ok) return p;
    const { o, same, tells } = p.value;
    if (same) return { ok: true, value: { number: o.number, status: o.status, told: null } };
    const { data, error } = await ctx.sb.from("orders").update({ status: input.status as OrderStatus }).eq("id", o.id).eq("version", input.version).select("id");
    if (error) return refusedBy(error);
    refreshOrder(ctx, o);
    if (!data?.length) return orderStale(ctx, o.id);
    if (tells) ctx.after(() => sendStageUpdate(o.number, tells));
    return { ok: true, value: { number: o.number, status: input.status, told: tells } };
  },
});

/** the date promised to the client (spec D7); empty takes it away. Rung "undo" */
export const setOrderDue = command<{ id: string; due: string }, { number: string }>({
  name: "orders.set_due",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Changer la date promise d'une commande", en: "Change an order's promised date" },
  input: z.object({ id: z.uuid(), due: z.union([z.literal(""), z.iso.date()]) }),
  async run(ctx, { id, due }) {
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    if (o.status === "cancelled") return refusedBy({ message: "order_cancelled" });
    const { data, error } = await ctx.sb.from("orders").update({ due_on: due || null }).eq("id", o.id).select("id");
    if (error) return refusedBy(error);
    if (!data?.length) return { ok: false, failed: fr("Le changement n'a pas été enregistré. Réessayez.") };
    refreshOrder(ctx, o);
    return { ok: true, value: { number: o.number } };
  },
});

/** a new price for the order, with the reason; never below what is already paid. Rung "tap" (money) */
export const changeOrderPrice = command<{ id: string; version: number; amount: string; reason: string }, { number: string; amount: number }>({
  name: "orders.change_price",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Changer le prix d'une commande", en: "Change an order's price" },
  input: z.object({ id: z.uuid(), version: z.number().int().nonnegative(), amount: z.string().max(20), reason: z.string().max(500) }),
  async run(ctx, { id, version, amount: typed, reason }) {
    const amount = amountOf(typed);
    if (amount === null) return invalidField("amount", fr("Le nouveau prix n'est pas un montant."));
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    const { error } = await ctx.sb.rpc("change_price", { p_order: o.id, p_version: version, p_amount: amount, p_reason: reason.trim() });
    if (error) return orderRefused(ctx, error, o.id);
    refreshOrder(ctx, o);
    return { ok: true, value: { number: o.number, amount } };
  },
});

type DepositOutcome = keyof typeof DEPOSIT_OUTCOME;

/** the order cancelled, with the reason and what becomes of money already paid. Rung "tap" */
export const cancelOrder = command<{ id: string; version: number; reason: string; outcome?: DepositOutcome }, { number: string }>({
  name: "orders.cancel",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Annuler une commande", en: "Cancel an order" },
  input: z.object({ id: z.uuid(), version: z.number().int().nonnegative(), reason: z.string().max(500), outcome: z.enum(Object.keys(DEPOSIT_OUTCOME) as [DepositOutcome, ...DepositOutcome[]]).optional() }),
  async run(ctx, { id, version, reason, outcome }) {
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    const { error } = await ctx.sb.rpc("cancel_order", { p_order: o.id, p_version: version, p_reason: reason.trim(), p_outcome: outcome ?? (null as unknown as string) });
    if (error) return orderRefused(ctx, error, o.id);
    refreshOrder(ctx, o);
    return { ok: true, value: { number: o.number } };
  },
});

/** a message to the client written in the team's own app (WhatsApp, a call, their mailbox): the tap is logged */
export const logOrderReply = command<{ id: string; kind: "whatsapp" | "call" | "email"; body?: string }, { number: string }>({
  name: "orders.log_reply",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter un message au client envoyé depuis son téléphone", en: "Log a message to the client sent from one's own phone" },
  input: z.object({ id: z.uuid(), kind: z.enum(["whatsapp", "call", "email"]), body: z.string().max(4000).optional() }),
  async run(ctx, { id, kind, body }) {
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    const { error } = await ctx.sb.from("order_events").insert({ order_id: o.id, kind, body: body ?? null });
    if (error) return { ok: false, failed: fr("Le message n'a pas été noté. Réessayez.") };
    refreshOrder(ctx, o);
    return { ok: true, value: { number: o.number } };
  },
});

export const addOrderNote = command<{ id: string; body: string }, { number: string }>({
  name: "orders.add_note",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Ajouter une note à une commande", en: "Add a note to an order" },
  input: z.object({ id: z.uuid(), body: z.string().max(4000) }),
  async run(ctx, { id, body }) {
    const text = body.trim();
    if (!text) return invalidField("body", fr("La note est vide."));
    const o = await loadOrder(ctx, id);
    if (!o) return { ok: false, conflict: ORDER_GONE };
    const { error } = await ctx.sb.from("order_events").insert({ order_id: o.id, kind: "note", body: text });
    if (error) return { ok: false, failed: fr("La note n'a pas été ajoutée. Réessayez.") };
    refreshOrder(ctx, o);
    return { ok: true, value: { number: o.number } };
  },
});

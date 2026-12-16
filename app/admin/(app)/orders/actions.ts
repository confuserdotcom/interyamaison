"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { after } from "next/server";
import { requireCan } from "@/lib/auth/session";
import { formatMAD, parseMAD } from "@/lib/money";
import { DEPOSIT_OUTCOME, PAY_KIND, PAY_METHOD, type OrderStatus, type PayKind, type PayMethod, isOrderStep, refusal } from "@/lib/quotes/labels";
import { cmiConfig } from "@/lib/payments/cmi";
import { SITE_URL } from "@/lib/site";
import { supabaseServer } from "@/lib/supabase/server";
import { sendStageUpdate } from "@/lib/track/send";

export type ActState = { seq: number; ok?: string; error?: string };
export type LinkState = ActState & { url?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;
const int = (v: unknown) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** the order as RLS lets this person see it */
async function load(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("orders").select("id, number, status, due_on, version, client_id, updated_by").eq("id", id).maybeSingle();
  return data ? { sb, o: data } : null;
}

const refresh = (o: { number: string; client_id: string }) => {
  revalidatePath(`/admin/orders/${o.number}`);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/clients/${o.client_id}`);
  revalidatePath("/admin");
};

async function why(sb: Sb, e: { message?: string; code?: string; details?: string }, orderId: string) {
  if (e.message === "stale") {
    const { data: o } = await sb.from("orders").select("updated_by").eq("id", orderId).maybeSingle();
    const { data: p } = o?.updated_by ? await sb.from("profiles").select("full_name").eq("id", o.updated_by).maybeSingle() : { data: null };
    const t = await adminT();
    if (p?.full_name) return t("{who} vient de modifier cette commande. La page montre maintenant son choix : vérifiez, puis refaites votre changement.", { who: p.full_name });
  }
  return refusal(e, formatMAD, e.details, await adminT());
}

export async function recordPayment(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette commande n'existe plus.") };
  const kind = String(f.get("kind") ?? "") as PayKind;
  const method = String(f.get("method") ?? "") as PayMethod;
  if (!(kind in PAY_KIND)) return { seq, error: fr("Dites si c'est l'acompte, le solde ou un autre versement.") };
  if (!(method in PAY_METHOD) || method === "cmi") return { seq, error: fr("Choisissez comment le client a payé.") };
  const amount = parseMAD(text(f, "amount", 20));
  if (!amount) return { seq, error: fr("Le montant n'est pas valable (par exemple 1 200 ou 1 200,50).") };
  const on = text(f, "received_on", 10);
  if (!DAY.test(on)) return { seq, error: fr("Indiquez la date du paiement.") };
  const { error } = await x.sb.rpc("record_payment", {
    p_order: x.o.id, p_kind: kind, p_method: method, p_amount: amount, p_on: on, p_note: text(f, "note", 500) || (null as unknown as string),
  });
  if (error) return { seq, error: await why(x.sb, error, x.o.id) };
  refresh(x.o);
  const t = await adminT();
  const v = { amount: formatMAD(amount) };
  return { seq, ok: kind === "refund" ? t("Remboursement de {amount} noté.", v) : method === "cod" ? t("{amount} noté, chez le coursier.", v) : t("{amount} encaissé.", v) };
}

async function payment(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("payments").select("id, orders(id, number, client_id), shop_orders(ref)").eq("id", id).maybeSingle();
  if (!data || (!data.orders && !data.shop_orders)) return null;
  // a web order's row (CON-52) may have no atelier order yet: refresh the web order's page then
  const refreshAll = () => {
    if (data.orders) refresh(data.orders);
    if (data.shop_orders) revalidatePath(`/admin/commandes/${data.shop_orders.ref}`);
  };
  return { sb, p: data, refresh: refreshAll };
}

export async function courierPaid(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const x = await payment(f.get("payment"));
  if (!x) return { seq, error: fr("Ce paiement n'existe plus.") };
  const on = text(f, "on", 10);
  if (!DAY.test(on)) return { seq, error: fr("Indiquez la date.") };
  const { error } = await x.sb.rpc("courier_paid", { p_payment: x.p.id, p_on: on });
  if (error) return { seq, error: refusal(error, formatMAD, error.details, await adminT()) };
  x.refresh();
  return { seq, ok: fr("Noté : l'argent est arrivé à l'atelier.") };
}

export async function voidPayment(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const x = await payment(f.get("payment"));
  if (!x) return { seq, error: fr("Ce paiement n'existe plus.") };
  const { error } = await x.sb.rpc("void_payment", { p_payment: x.p.id, p_reason: text(f, "reason", 500) });
  if (error) return { seq, error: refusal(error, formatMAD, error.details, await adminT()) };
  x.refresh();
  return { seq, ok: fr("Paiement barré.") };
}

/** the step and the promised date; refused when someone changed them in between */
/**
 * The order's step (CON-183): the primary moves it one step, the facts' Étape asks first, both
 * land here. The version the page showed must still be the order's: someone else's change is
 * never overwritten, the answer says who. The client hears of a new stage by e-mail, after the
 * answer (delivered then done is one stage for the client: one e-mail). The promised date stays.
 */
export async function moveOrderStep(id: string, version: number, status: string): Promise<{ ok?: true; error?: string }> {
  await requireCan("sales.write");
  const t = await adminT();
  const input = z.object({ id: z.string().regex(UUID), version: z.number().int().nonnegative(), status: z.string().refine(isOrderStep) }).safeParse({ id, version, status });
  if (!input.success) return { error: t("Étape inconnue.") };
  const x = await load(input.data.id);
  if (!x) return { error: t("Cette commande n'existe plus.") };
  if (x.o.status === "cancelled") return { error: refusal({ message: "order_cancelled" }, formatMAD, undefined, t) };
  if (x.o.version !== input.data.version) {
    refresh(x.o);
    return { error: await why(x.sb, { message: "stale" }, x.o.id) };
  }
  if (input.data.status === x.o.status) return { ok: true };
  const { data, error } = await x.sb.from("orders").update({ status: input.data.status as OrderStatus }).eq("id", x.o.id).eq("version", input.data.version).select("id");
  if (error) return { error: refusal(error, formatMAD, undefined, t) };
  if (!data?.length) {
    refresh(x.o);
    return { error: await why(x.sb, { message: "stale" }, x.o.id) };
  }
  refresh(x.o);
  const stage = (s: string) => (s === "done" ? "delivered" : s);
  if (stage(input.data.status) !== stage(x.o.status)) after(() => sendStageUpdate(x.o.number, stage(input.data.status)));
  return { ok: true };
}

/** the production board's form for one card or several (BoardMove, advanceOrders): moveOrderStep, from a form */
export async function setOrderStep(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const r = await moveOrderStep(String(f.get("id") ?? ""), version, String(f.get("status") ?? ""));
  return r.error ? { seq, error: r.error } : { seq, ok: fr("Enregistré.") };
}

/** the date promised to the client, saved the moment it is picked (spec D7); empty takes it away */
export async function saveOrderDue(id: string, due: string): Promise<{ ok?: true; error?: string }> {
  await requireCan("sales.write");
  const t = await adminT();
  const input = z.object({ id: z.string().regex(UUID), due: z.union([z.literal(""), z.string().regex(DAY)]) }).safeParse({ id, due });
  if (!input.success) return { error: t("La date promise n'est pas une date.") };
  const x = await load(input.data.id);
  if (!x) return { error: t("Cette commande n'existe plus.") };
  if (x.o.status === "cancelled") return { error: refusal({ message: "order_cancelled" }, formatMAD, undefined, t) };
  const { data, error } = await x.sb.from("orders").update({ due_on: input.data.due || null }).eq("id", x.o.id).select("id");
  if (error || !data?.length) return { error: error ? refusal(error, formatMAD, undefined, t) : t("Le changement n'a pas été enregistré. Réessayez.") };
  refresh(x.o);
  return { ok: true };
}

export async function changePrice(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette commande n'existe plus.") };
  const amount = parseMAD(text(f, "amount", 20));
  if (amount === null) return { seq, error: fr("Le nouveau prix n'est pas un montant.") };
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const { error } = await x.sb.rpc("change_price", { p_order: x.o.id, p_version: version, p_amount: amount, p_reason: text(f, "reason", 500) });
  if (error) return { seq, error: await why(x.sb, error, x.o.id) };
  refresh(x.o);
  const t = await adminT();
  return { seq, ok: t("Nouveau prix : {price}.", { price: formatMAD(amount) }) };
}

export async function cancelOrder(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette commande n'existe plus.") };
  const outcome = String(f.get("outcome") ?? "");
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const { error } = await x.sb.rpc("cancel_order", {
    p_order: x.o.id, p_version: version, p_reason: text(f, "reason", 500),
    p_outcome: outcome in DEPOSIT_OUTCOME ? outcome : (null as unknown as string),
  });
  if (error) return { seq, error: await why(x.sb, error, x.o.id) };
  refresh(x.o);
  return { seq, ok: fr("Commande annulée.") };
}

/** a WhatsApp reminder written in the staff's own app: the tap is logged */
export async function logOrderReply(id: string, kind: "whatsapp" | "call" | "email", body?: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (kind !== "whatsapp" && kind !== "call" && kind !== "email") return { error: fr("Réponse inconnue.") };
  const x = await load(id);
  if (!x) return { error: fr("Cette commande n'existe plus.") };
  const { error } = await x.sb.from("order_events").insert({ order_id: x.o.id, kind, body: body?.slice(0, 4000) ?? null });
  if (error) return { error: fr("Le message n'a pas été noté. Réessayez.") };
  refresh(x.o);
  return {};
}

export async function addOrderNote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette commande n'existe plus.") };
  const body = text(f, "body", 4000);
  if (!body) return { seq, error: fr("La note est vide.") };
  const { error } = await x.sb.from("order_events").insert({ order_id: x.o.id, kind: "note", body });
  if (error) return { seq, error: fr("La note n'a pas été ajoutée. Réessayez.") };
  refresh(x.o);
  return { seq, ok: fr("Note ajoutée.") };
}


/** a card payment link (CMI) for the deposit, the balance or another amount; an older open link closes */
export async function createPayLink(_: LinkState, f: FormData): Promise<LinkState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  if (!cmiConfig()) return { seq, error: fr("Le paiement par carte n'est pas encore branché sur ce site.") };
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Cette commande n'existe plus.") };
  const kind = String(f.get("kind") ?? "");
  if (kind !== "deposit" && kind !== "balance" && kind !== "other") return { seq, error: fr("Dites si c'est l'acompte, le solde ou un autre montant.") };
  const amount = parseMAD(text(f, "amount", 20));
  if (!amount) return { seq, error: fr("Le montant n'est pas valable (par exemple 1 200 ou 1 200,50).") };
  const days = int(f.get("days")) ?? 7;
  const { data: token, error } = await x.sb.rpc("create_payment_link", { p_order: x.o.id, p_kind: kind, p_amount: amount, p_days: days });
  if (error || !token) return { seq, error: error ? refusal(error, formatMAD, error.details, await adminT()) : fr("Le lien n'a pas été créé. Réessayez.") };
  refresh(x.o);
  const t = await adminT();
  return { seq, ok: t("Lien de {amount} prêt.", { amount: formatMAD(amount) }), url: `${SITE_URL}/payer/${token}` };

}

export async function cancelPayLink(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const id = f.get("link");
  if (typeof id !== "string" || !UUID.test(id)) return { seq, error: fr("Ce lien n'existe plus.") };
  const sb = await supabaseServer();
  const { data: l } = await sb.from("payment_links").select("id, orders(number, client_id)").eq("id", id).maybeSingle();
  if (!l?.orders) return { seq, error: fr("Ce lien n'existe plus.") };
  const { error } = await sb.rpc("cancel_payment_link", { p_link: l.id });
  if (error) return { seq, error: refusal(error, formatMAD) };
  refresh(l.orders);
  return { seq, ok: fr("Lien annulé : il ne permet plus de payer.") };
}

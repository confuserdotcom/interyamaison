"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import {
  addOrderNote as addNoteCmd, cancelOrder as cancelCmd, changeOrderPrice, logOrderReply as logReplyCmd,
  moveOrderStep as moveStepCmd, setOrderDue,
} from "@/lib/admin/commands/orders/order";
import {
  cancelPayLink as cancelLinkCmd, courierPaid as courierPaidCmd, createPayLink as createLinkCmd,
  recordPayment as recordPaymentCmd, voidPayment as voidPaymentCmd,
} from "@/lib/admin/commands/orders/payments";
import { spoken } from "@/lib/admin/commands/spoken";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";

/*
 * The order page's actions: each reads its form and runs a command from lib/admin/commands/orders
 * (CON-330), the same code the assistant runs. Messages come back in the person's language.
 */

export type ActState = { seq: number; ok?: string; error?: string };
export type LinkState = ActState & { url?: string };

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;
const int = (v: unknown) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);
const GONE = fr("Cette commande n'existe plus.");
/** which input field an old page or a wrong pick sent: the first path of a malformed answer */
const badField = (o: { malformed: string[] }) => o.malformed[0]?.split(/[.:]/)[0];

export async function recordPayment(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const o = await execute(recordPaymentCmd, {
    id: f.get("id"), kind: f.get("kind"), method: f.get("method"), amount: text(f, "amount", 20),
    receivedOn: text(f, "received_on", 10), note: text(f, "note", 500) || undefined,
  }, await commandCtx());
  if (!o.ok) {
    if ("malformed" in o) {
      const field = badField(o);
      return { seq, error: field === "kind" ? fr("Dites si c'est l'acompte, le solde ou un autre versement.") : field === "method" ? fr("Choisissez comment le client a payé.") : field === "receivedOn" ? fr("Indiquez la date du paiement.") : GONE };
    }
    return { seq, error: await spoken(o, GONE) };
  }
  const t = await adminT();
  const v = { amount: formatMAD(o.value.amount) };
  return { seq, ok: o.value.kind === "refund" ? t("Remboursement de {amount} noté.", v) : o.value.method === "cod" ? t("{amount} noté, chez le coursier.", v) : t("{amount} encaissé.", v) };
}

export async function courierPaid(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const o = await execute(courierPaidCmd, { payment: f.get("payment"), on: text(f, "on", 10) }, await commandCtx());
  if (o.ok) return { seq, ok: fr("Noté : l'argent est arrivé à l'atelier.") };
  if ("malformed" in o) return { seq, error: badField(o) === "on" ? fr("Indiquez la date.") : fr("Ce paiement n'existe plus.") };
  return { seq, error: await spoken(o) };
}

export async function voidPayment(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const o = await execute(voidPaymentCmd, { payment: f.get("payment"), reason: text(f, "reason", 500) }, await commandCtx());
  return o.ok ? { seq, ok: fr("Paiement barré.") } : { seq, error: await spoken(o, fr("Ce paiement n'existe plus.")) };
}

/**
 * The order's step (CON-183): the primary moves it one step, the facts' Étape asks first, both
 * land here. Someone else's change is never overwritten: the answer says who. The client hears of
 * a new stage by e-mail, after the answer.
 */
export async function moveOrderStep(id: string, version: number, status: string): Promise<{ ok?: true; error?: string }> {
  await requireCan("sales.write");
  const o = await execute(moveStepCmd, { id, version, status }, await commandCtx());
  return o.ok ? { ok: true } : { error: await spoken(o, fr("Étape inconnue.")) };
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
  const o = await execute(setOrderDue, { id, due }, await commandCtx());
  return o.ok ? { ok: true } : { error: await spoken(o, fr("La date promise n'est pas une date.")) };
}

export async function changePrice(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const o = await execute(changeOrderPrice, { id: f.get("id"), version, amount: text(f, "amount", 20), reason: text(f, "reason", 500) }, await commandCtx());
  if (!o.ok) return { seq, error: await spoken(o, GONE) };
  const t = await adminT();
  return { seq, ok: t("Nouveau prix : {price}.", { price: formatMAD(o.value.amount) }) };
}

export async function cancelOrder(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const outcome = String(f.get("outcome") ?? "");
  const o = await execute(cancelCmd, { id: f.get("id"), version, reason: text(f, "reason", 500), outcome: outcome || undefined }, await commandCtx());
  return o.ok ? { seq, ok: fr("Commande annulée.") } : { seq, error: await spoken(o, GONE) };
}

/** a WhatsApp reminder written in the staff's own app: the tap is logged */
export async function logOrderReply(id: string, kind: "whatsapp" | "call" | "email", body?: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(logReplyCmd, { id, kind, body: body?.slice(0, 4000) }, await commandCtx());
  if (o.ok) return {};
  if ("malformed" in o) return { error: badField(o) === "kind" ? fr("Réponse inconnue.") : GONE };
  return { error: await spoken(o) };
}

export async function addOrderNote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const o = await execute(addNoteCmd, { id: f.get("id"), body: text(f, "body", 4000) }, await commandCtx());
  return o.ok ? { seq, ok: fr("Note ajoutée.") } : { seq, error: await spoken(o, GONE) };
}

/** a card payment link (CMI) for the deposit, the balance or another amount; an older open link closes */
export async function createPayLink(_: LinkState, f: FormData): Promise<LinkState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const days = int(f.get("days"));
  const o = await execute(createLinkCmd, { id: f.get("id"), kind: f.get("kind"), amount: text(f, "amount", 20), days: days ?? undefined }, await commandCtx());
  if (!o.ok) {
    if ("malformed" in o) return { seq, error: badField(o) === "kind" ? fr("Dites si c'est l'acompte, le solde ou un autre montant.") : GONE };
    return { seq, error: await spoken(o, GONE) };
  }
  const t = await adminT();
  return { seq, ok: t("Lien de {amount} prêt.", { amount: formatMAD(o.value.amount) }), url: o.value.url };
}

export async function cancelPayLink(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const o = await execute(cancelLinkCmd, { link: f.get("link") }, await commandCtx());
  return o.ok ? { seq, ok: fr("Lien annulé : il ne permet plus de payer.") } : { seq, error: await spoken(o, fr("Ce lien n'existe plus.")) };
}

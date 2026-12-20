"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { convertShopOrder, decideReceipt as decideCmd, recordShopPayment as recordCmd, saveShopOrder } from "@/lib/admin/commands/shop/orders";
import { screenMessage } from "@/lib/admin/commands/screen";
import { spoken } from "@/lib/admin/commands/spoken";
import { convertRefusal } from "@/lib/admin/convert";
import { requireCan } from "@/lib/auth/session";
import { formatMAD } from "@/lib/money";

/* A web order's page, on the shop.*_order, record_payment and decide_receipt commands (CON-330). */

export type OrderState = { ok?: string; error?: string; seq: number };
export type PayState = { seq: number; ok?: string; error?: string };

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function saveOrder(prev: OrderState, form: FormData): Promise<OrderState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const o = await execute(saveShopOrder, { ref: str(form, "ref"), version: Number(form.get("version")), status: str(form, "status"), staffNote: str(form, "staff_note") }, await commandCtx());
  if (o.ok) return { seq, ok: fr("Enregistré.") };
  return { seq, error: screenMessage(o, fr("Vérifiez les champs.")) };
}

/**
 * "Convert to atelier order" (CON-24, ADR 0002), through shop.convert_order; on success, opens the
 * atelier order.
 */
export async function convertOrder(prev: OrderState, form: FormData): Promise<OrderState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const o = await execute(convertShopOrder, { ref: str(form, "ref"), version: Number(form.get("version")) }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o, convertRefusal({ message: "not_found" })) };
  redirect(`/admin/orders/${o.value.order}`);
}

/**
 * Money the team takes for a web order is a row in the one payments ledger (CON-52, ADR 0020);
 * once the order is an atelier order, money is recorded there.
 */
export async function recordShopPayment(prev: PayState, form: FormData): Promise<PayState> {
  await requireCan("payments.write");
  const seq = prev.seq + 1;
  const o = await execute(recordCmd, {
    ref: str(form, "ref"), method: str(form, "method"), amount: str(form, "amount"), receivedOn: str(form, "received_on"),
    note: str(form, "note").trim().slice(0, 500) || undefined,
  }, await commandCtx());
  if (!o.ok) {
    if ("malformed" in o) {
      const field = o.malformed[0]?.split(/[.:]/)[0];
      return { seq, error: field === "method" ? fr("Choisissez comment le client a payé.") : field === "receivedOn" ? fr("Indiquez la date du paiement.") : fr("Cette commande n'existe plus.") };
    }
    return { seq, error: await spoken(o) };
  }
  const t = await adminT();
  return { seq, ok: t("{amount} encaissé.", { amount: formatMAD(o.value.amount) }) };
}

/**
 * What a person says of a client's receipt (CON-298, ADR 0027): the money arrived, or it did not,
 * with the words the client reads on the order page.
 */
export async function decideReceipt(prev: PayState, form: FormData): Promise<PayState> {
  await requireCan("payments.write");
  const seq = prev.seq + 1;
  const refuse = form.get("do") === "refuse";
  const o = await execute(decideCmd, {
    id: str(form, "id"), act: refuse ? "refuse" : "confirm",
    reason: refuse ? str(form, "reason").trim().slice(0, 300) : undefined,
    amount: refuse ? undefined : str(form, "amount"), receivedOn: refuse ? undefined : str(form, "received_on"),
  }, await commandCtx());
  if (!o.ok) return { seq, error: await spoken(o, fr("Ce reçu n'existe plus.")) };
  const t = await adminT();
  return { seq, ok: o.value.act === "refuse" ? t("Reçu refusé. Le client le voit sur sa commande.") : t("{amount} encaissé.", { amount: formatMAD(o.value.amount ?? 0) }) };
}

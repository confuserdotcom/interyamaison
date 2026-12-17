"use server";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { convertRefusal } from "@/lib/admin/convert";
import { orderStatuses } from "@/lib/admin/orders";
import { toE164 } from "@/lib/admin/phone";
import { requireCan } from "@/lib/auth/session";
import { formatMAD, parseMAD } from "@/lib/money";
import { ORDER_REF } from "@/lib/shop/order";
import { PAY_METHOD, type PayMethod, refusal } from "@/lib/quotes/labels";
import { supabaseServer } from "@/lib/supabase/server";

const schema = z.object({
  ref: z.string().regex(ORDER_REF),
  version: z.coerce.number().int(),
  status: z.enum(orderStatuses as [string, ...string[]]),
  staff_note: z.string().max(2000),
});

export type OrderState = { ok?: string; error?: string; seq: number };

export async function saveOrder(prev: OrderState, form: FormData): Promise<OrderState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const r = schema.safeParse(Object.fromEntries(form));
  if (!r.success) return { seq, error: fr("Vérifiez les champs.") };
  const { ref, version, ...patch } = r.data;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("shop_orders").update(patch as never).eq("ref", ref).eq("version", version).select("version").maybeSingle();
  if (error) return { seq, error: fr("Enregistrement impossible. Réessayez.") };
  if (!data) return { seq, error: fr("Modifiée entre-temps par quelqu'un d'autre. Rechargez la page.") };
  revalidatePath(`/admin/commandes/${ref}`);
  revalidatePath("/admin/orders");
  return { seq, ok: fr("Enregistré.") };
}

const convertSchema = z.object({ ref: schema.shape.ref, version: schema.shape.version });

/**
 * "Convert to atelier order" (CON-24, ADR 0002). One database call does it all or nothing,
 * copies the amounts as the website charged them, and returns the same atelier order if the
 * web order was converted already. On success, opens the atelier order.
 */
export async function convertOrder(prev: OrderState, form: FormData): Promise<OrderState> {
  await requireCan("sales.write");
  const seq = prev.seq + 1;
  const r = convertSchema.safeParse(Object.fromEntries(form));
  if (!r.success) return { seq, error: convertRefusal({ message: "not_found" }) };
  const sb = await supabaseServer();
  const { data: o } = await sb.from("shop_orders").select("phone").eq("ref", r.data.ref).maybeSingle();
  if (!o) return { seq, error: convertRefusal({ message: "not_found" }) };
  const { data: number, error } = await sb.rpc("convert_shop_order", {
    p_ref: r.data.ref,
    p_version: r.data.version,
    // an unreadable number gives null, and the function then finds the client by e-mail;
    // the generated types cannot say "or null", hence the cast
    p_phone: toE164(o.phone) as string,
  });
  if (error || !number) return { seq, error: convertRefusal(error) };
  revalidatePath(`/admin/commandes/${r.data.ref}`);
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${number}`);
}

export type PayState = { seq: number; ok?: string; error?: string };

/**
 * Money staff take for a web order (cash, transfer, cheque, terminal, cash on delivery) is a row
 * in the one payments ledger (CON-52, ADR 0020), with its method and date. The database decides
 * deposit or balance, moves the paid total and the step, and refuses once the order is an atelier
 * order: from then on money is recorded there.
 */
export async function recordShopPayment(prev: PayState, form: FormData): Promise<PayState> {
  await requireCan("payments.write");
  const seq = prev.seq + 1;
  const ref = String(form.get("ref") ?? "");
  if (!schema.shape.ref.safeParse(ref).success) return { seq, error: fr("Cette commande n'existe plus.") };
  const method = String(form.get("method") ?? "") as PayMethod;
  if (!(method in PAY_METHOD) || method === "cmi") return { seq, error: fr("Choisissez comment le client a payé.") };
  const amount = parseMAD(String(form.get("amount") ?? ""));
  // web orders are whole dirhams until CON-210
  if (!amount || amount % 100 !== 0) return { seq, error: fr("Le montant n'est pas valable : en dirhams entiers (par exemple 1 200).") };
  const on = String(form.get("received_on") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return { seq, error: fr("Indiquez la date du paiement.") };
  const note = String(form.get("note") ?? "").trim().slice(0, 500);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("record_shop_payment", {
    p_ref: ref, p_method: method, p_amount_c: amount, p_on: on, p_note: note || (null as unknown as string),
  });
  const t = await adminT();
  if (error) return { seq, error: error.message === "converted" ? t("Cette commande est devenue une commande atelier : notez le paiement là-bas.") : refusal(error, formatMAD, error.details, t) };
  revalidatePath(`/admin/commandes/${ref}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return { seq, ok: t("{amount} encaissé.", { amount: formatMAD(amount) }) };
}

/**
 * What a person says of a client's receipt (CON-298, ADR 0027): the money arrived, which writes one
 * row in the payments ledger, or it did not, with the words the client reads on the order page.
 */
export async function decideReceipt(prev: PayState, form: FormData): Promise<PayState> {
  await requireCan("payments.write");
  const seq = prev.seq + 1;
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { seq, error: fr("Ce reçu n'existe plus.") };
  const sb = await supabaseServer(), t = await adminT();
  let ok: string, error;
  if (form.get("do") === "refuse") {
    const reason = String(form.get("reason") ?? "").trim().slice(0, 300);
    if (!reason) return { seq, error: t("Écrivez la raison : le client la lira.") };
    ({ error } = await sb.rpc("refuse_shop_receipt", { p_id: id.data, p_reason: reason }));
    ok = t("Reçu refusé. Le client le voit sur sa commande.");
  } else {
    const amount = parseMAD(String(form.get("amount") ?? ""));
    if (!amount) return { seq, error: t("Le montant n'est pas valable.") };
    const on = String(form.get("received_on") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return { seq, error: t("Indiquez la date du paiement.") };
    ({ error } = await sb.rpc("confirm_shop_receipt", { p_id: id.data, p_amount_c: amount, p_on: on }));
    ok = t("{amount} encaissé.", { amount: formatMAD(amount) });
  }
  if (error) return { seq, error: refusal(error, formatMAD, error.details, t) };
  revalidatePath("/admin/commandes/[ref]", "page");
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return { seq, ok };
}

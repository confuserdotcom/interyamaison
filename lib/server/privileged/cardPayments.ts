import "server-only";
import type { CmiResult } from "@/lib/payments/cmi";
import type { ShopPaymentResult } from "@/lib/payments/shopPayment";
import { supabaseService } from "@/lib/supabase/service";

/*
 * Card payments CMI tells us about, server to server.
 *
 * The gate: nobody is signed in; CMI's signature is the proof. Both record functions take only the
 * "approved" answer of readCmiCallback(), which has checked the signature and the client id. The
 * database functions then check the amount, and record a transaction id once (ADR 0018).
 */

export type Approved = Extract<CmiResult, { kind: "approved" }>;

/** a web-shop order (shop_orders); the answer goes to shopPaymentAnswer() */
export async function recordShopCardPayment(p: Approved): Promise<ShopPaymentResult> {
  return await supabaseService().rpc("record_shop_cmi_payment", { p_ref: p.oid, p_amount_c: p.amountC, p_external_id: p.transId });
}

/** a payment link on a quote or an atelier order; data is "recorded" the first time */
export async function recordAtelierCardPayment(p: Approved): Promise<{ data: string | null; error: { message: string } | null }> {
  return await supabaseService().rpc("record_cmi_payment", { p_oid: p.oid, p_amount: p.amountC, p_external_id: p.transId });
}

/** web orders showing less paid than CMI took for them; only the cron asks, after its secret was checked */
export async function shopCardShort(): Promise<{ ref: string; paid_c: number; card_c: number }[]> {
  const { data, error } = await supabaseService().rpc("shop_cmi_short");
  if (error) throw new Error(error.message);
  return (data ?? []) as { ref: string; paid_c: number; card_c: number }[];
}

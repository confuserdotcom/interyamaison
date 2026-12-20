import "server-only";
import { clientIp } from "@/lib/ai/limit";
import { ipHash } from "@/lib/requests/submit";
import { type AtelierFacts, atelierProgress, orderPageOpen } from "@/lib/shop/atelierProgress";
import type { CartLine, Totals } from "@/lib/shop/order";
import { cToDh, orderTotals } from "@/lib/shop/orderMoney";
import type { PageReceipt } from "@/lib/shop/receipts";
import type { PaymentId } from "@/lib/shop/settings";
import { toE164 } from "@/lib/admin/phone";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";
import { takeRate } from "./rateLimit";

/*
 * The client's order page, /[lang]/commande/[ref] (CON-213). The visitor is not signed in: the
 * order reference in the link is the only key, so these reads use the service-role client.
 *
 * The gate, for every function here:
 * - the caller has checked the reference against ORDER_REF (10 random characters, 6 for old orders);
 * - orderPageAllowed() was called first, so one connection cannot guess references;
 * - an order is shown for a week after it was placed; once the atelier has it, while the work
 *   goes on and 90 days after (orderPageOpen, CON-220);
 * - of the atelier order behind it, only the status and the dates of its steps are read: never
 *   its notes, people or money;
 * - readOrderForPage() returns no address, e-mail or phone. Only readCardPayment() returns the
 *   e-mail and phone, for the signed CMI form built when the client presses Pay, never for a page.
 */

/**
 * Order pages one visitor may open (and Pay presses) per hour. A client looks at their order a
 * few times; with 10-character references and 10,000 orders on file, 60 tries an hour need
 * about 200,000 years to hit one.
 */
export const ORDER_PAGE_PER_HOUR = 60;

/**
 * True when this visitor may open an order page now. Counted in the database
 * (`take_rate_limit`, shared by every server instance), keyed by the hashed address.
 * A failed check refuses, as for the checkout (CON-211): the page reads the same database,
 * so it could not have been shown anyway. With no database configured (local dev, the
 * static e2e job) there is no order to protect and nothing is counted.
 */
export async function orderPageAllowed(h: Headers): Promise<boolean> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !secret) return true;
  try {
    return await takeRate(`order-page:${ipHash(clientIp(h), secret)}`, ORDER_PAGE_PER_HOUR);
  } catch (e) {
    console.error("[order page] rate check failed, refusing:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** The atelier order a web order became (CON-220): its status and the dates of its steps. */
async function atelierOf(shopId: string): Promise<AtelierFacts | null> {
  const db = supabaseService();
  const { data: o } = await db.from("orders").select("id, status, created_at").eq("shop_order_id", shopId).maybeSingle();
  if (!o) return null;
  const { data: ev } = await db.from("order_events").select("meta, at").eq("order_id", o.id).eq("kind", "status").order("at");
  const steps = (ev ?? []).flatMap((e) => {
    const to = (e.meta as { to?: unknown } | null)?.to;
    return typeof to === "string" ? [{ to, at: e.at }] : [];
  });
  return { status: o.status, at: o.created_at, steps };
}

/** what the order page shows: the order without the client's address, e-mail or phone; amounts in dirhams, as the shop shows them */
export type PageOrder = { ref: string; lines: CartLine[]; totals: Totals; payment: PaymentId; name: string; city: string; paid: number; atelier: AtelierFacts | null; /** the last payment receipt the client sent, never its file (CON-298) */ receipt: PageReceipt | null; mailed: boolean };

export async function readOrderForPage(ref: string): Promise<PageOrder | null> {
  if (!serviceConfigured()) return null;
  const { data } = await supabaseService().from("shop_orders")
    .select("id, ref, lines, subtotal_c, delivery_c, total_c, deposit_c, paid_c, has_estimate, payment_method, customer_name, city, created_at, email")
    .eq("ref", ref).maybeSingle();
  if (!data) return null;
  const [atelier, { data: last }] = await Promise.all([
    atelierOf(data.id),
    supabaseService().from("shop_receipts").select("status, reason, created_at").eq("shop_order_id", data.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!orderPageOpen(data.created_at, atelier)) return null;
  return { receipt: last ? { status: last.status as PageReceipt["status"], reason: last.reason, at: last.created_at } : null, mailed: !!data.email, ref: data.ref, lines: data.lines as unknown as CartLine[], totals: orderTotals(data), payment: data.payment_method as PaymentId, name: data.customer_name.split(" ")[0], city: data.city, paid: cToDh(data.paid_c), atelier };
}

/**
 * What the CMI form needs when the client presses Pay: the amounts and how to reach the client.
 * Amounts in centimes, as CMI takes them (CON-210). Null when the page would not be shown, and when the atelier cancelled the order: a cancelled
 * order asks for nothing, the atelier talks to the client about any refund (CON-220).
 */
export type CardPayment = { totalC: number; depositC: number; paidC: number; payment: PaymentId; name: string; email: string | null; phone: string };

export async function readCardPayment(ref: string): Promise<CardPayment | null> {
  if (!serviceConfigured()) return null;
  const { data } = await supabaseService().from("shop_orders")
    .select("id, total_c, deposit_c, paid_c, payment_method, customer_name, email, phone, created_at")
    .eq("ref", ref).maybeSingle();
  if (!data) return null;
  const atelier = await atelierOf(data.id);
  if (!orderPageOpen(data.created_at, atelier) || (atelier && atelierProgress(atelier).cancelled)) return null;
  return { totalC: data.total_c, depositC: data.deposit_c, paidC: data.paid_c, payment: data.payment_method as PaymentId, name: data.customer_name.split(" ")[0], email: data.email, phone: data.phone };
}

/**
 * True when this order exists, can still be shown, and was placed with this phone (CON-297). The
 * caller counts the try first (orderPageAllowed), and says the same words for a wrong number and a
 * wrong phone, so neither can be guessed from the answer.
 */
export async function orderHasPhone(ref: string, phone: string): Promise<boolean> {
  if (!serviceConfigured()) return false;
  const { data } = await supabaseService().from("shop_orders").select("id, phone, created_at").eq("ref", ref).maybeSingle();
  const asked = toE164(phone);
  if (!data || !asked || toE164(data.phone) !== asked) return false;
  return orderPageOpen(data.created_at, await atelierOf(data.id));
}

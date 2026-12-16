import "server-only";
import { clientIp } from "@/lib/ai/limit";
import { ipHash } from "@/lib/requests/submit";
import type { CartLine, Totals } from "@/lib/shop/order";
import type { PaymentId } from "@/lib/shop/settings";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The client's order page, /[lang]/commande/[ref] (CON-213). The visitor is not signed in: the
 * order reference in the link is the only key, so these reads use the service-role client.
 *
 * The gate, for every function here:
 * - the caller has checked the reference against ORDER_REF (10 random characters, 6 for old orders);
 * - orderPageAllowed() was called first, so one connection cannot guess references;
 * - an order is shown for a week after it was placed, never after;
 * - readOrderForPage() returns no address, e-mail or phone. Only readCardPayment() returns the
 *   e-mail and phone, for the signed CMI form built when the client presses Pay, never for a page.
 */

/**
 * Order pages one visitor may open (and Pay presses) per hour. A client looks at their order a
 * few times; with 10-character references and 10,000 orders on file, 60 tries an hour need
 * about 200,000 years to hit one.
 */
export const ORDER_PAGE_PER_HOUR = 60;

const WEEK = 7 * 86_400_000;
const shown = (createdAt: string, now = Date.now()) => now - new Date(createdAt).getTime() <= WEEK;
const configured = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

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
    const { data, error } = await supabaseService().rpc("take_rate_limit", {
      p_key: `order-page:${ipHash(clientIp(h), secret)}`, p_max: ORDER_PAGE_PER_HOUR, p_window: "1 hour",
    });
    if (error) throw new Error(error.message);
    return data === true;
  } catch (e) {
    console.error("[order page] rate check failed, refusing:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** what the order page shows: the order without the client's address, e-mail or phone */
export type PageOrder = { ref: string; lines: CartLine[]; totals: Totals; payment: PaymentId; name: string; city: string; paid: number };

export async function readOrderForPage(ref: string): Promise<PageOrder | null> {
  if (!configured()) return null;
  const { data } = await supabaseService().from("shop_orders")
    .select("ref, lines, subtotal, delivery, total, deposit, paid, has_estimate, payment_method, customer_name, city, created_at")
    .eq("ref", ref).maybeSingle();
  if (!data || !shown(data.created_at)) return null;
  const totals: Totals = { subtotal: data.subtotal, delivery: data.delivery, total: data.total, deposit: data.deposit, balance: data.total - data.deposit, custom: data.deposit > 0, estimate: data.has_estimate };
  return { ref: data.ref, lines: data.lines as unknown as CartLine[], totals, payment: data.payment_method as PaymentId, name: data.customer_name.split(" ")[0], city: data.city, paid: data.paid };
}

/** what the CMI form needs when the client presses Pay: the amounts and how to reach the client */
export type CardPayment = { total: number; deposit: number; paid: number; payment: PaymentId; name: string; email: string | null; phone: string };

export async function readCardPayment(ref: string): Promise<CardPayment | null> {
  if (!configured()) return null;
  const { data } = await supabaseService().from("shop_orders")
    .select("total, deposit, paid, payment_method, customer_name, email, phone, created_at")
    .eq("ref", ref).maybeSingle();
  if (!data || !shown(data.created_at)) return null;
  return { total: data.total, deposit: data.deposit, paid: data.paid, payment: data.payment_method as PaymentId, name: data.customer_name.split(" ")[0], email: data.email, phone: data.phone };
}

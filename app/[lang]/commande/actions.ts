"use server";
import { headers } from "next/headers";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { clientIp, ipHash } from "@/lib/requests/submit";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import {
  type CartLine, type Checkout, type Totals, allowedPayments, checkoutSchema, orderMessage, orderRef, priceLine, totals,
} from "@/lib/shop/order";
import { orderEmail, storeOrder } from "@/lib/shop/storeOrder";
import type { PaymentId } from "@/lib/shop/settings";
import { supabaseService } from "@/lib/supabase/service";

export type PlaceResult =
  | { ok: true; ref: string; stored: boolean; lines: CartLine[]; totals: Totals; payment: PaymentId; message: string }
  | { ok: false; errors: Partial<Record<"name" | "phone" | "city" | "lines" | "server" | "payment" | "zone" | "gone" | "rate" | "unsaved", true>> };

const hasDb = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

/** CON-100: true when the caller went over the limit (5 orders, or 10 leads, an hour per address) */
async function limited(fn: "order_rate" | "lead_rate", forwarded: string | null): Promise<boolean> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!hasDb() || !key) return false;
  const ip = clientIp(forwarded);
  const { error } = await supabaseService().rpc(fn, { p_ip_hash: ip ? ipHash(ip, key) : undefined });
  return error?.message === "rate_limited";
}

/** Checks, re-prices and records an order. Never trusts a price from the browser. */
export async function placeOrder(input: unknown): Promise<PlaceResult> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, true> = {};
    for (const i of parsed.error.issues) {
      const k = String(i.path[0]);
      if (k === "website") return { ok: false, errors: { server: true } };
      errors[["name", "phone", "city", "lines", "payment"].includes(k) ? k : "server"] = true;
    }
    return { ok: false, errors };
  }
  const c = parsed.data;
  // before any work: a script flooding the checkout is held here, not after re-pricing (CON-100)
  const h = await headers();
  if (await limited("order_rate", h.get("x-forwarded-for"))) return { ok: false, errors: { rate: true } };
  const [products, settings, promotions] = await Promise.all([getProducts(), getShopSettings(), getPromotions(c.code)]);
  // promotions are applied by priceFor, inside priceLine, at this moment (ADR 0006)
  const deal = { promotions, now: new Date(), code: c.code };
  const lines = c.lines.map((l) => priceLine(l as CartLine, products, settings, deal, c.lang)).filter((l): l is CartLine => !!l);
  // a piece, size or finish no longer sold is never dropped quietly: the client would pay for less than they chose (CON-99)
  if (lines.length !== c.lines.length) return { ok: false, errors: { gone: true } };
  if (!settings.zones.some((z) => z.id === c.zone)) return { ok: false, errors: { zone: true } };
  const t = totals(lines, c.zone, settings);
  if (!allowedPayments(settings, t.custom).includes(c.payment)) return { ok: false, errors: { payment: true } };

  let ref = orderRef();
  let stored = false;
  if (hasDb()) {
    const sb = supabaseService();
    const insert = async (r: string) => await sb.from("shop_orders").insert({
      ref: r, payment_method: c.payment, lang: c.lang, customer_name: c.name, phone: c.phone, email: c.email || null,
      city: c.city, address: c.address || null, zone: c.zone, note: c.note || null,
      lines: lines as unknown as never, subtotal: t.subtotal, delivery: t.delivery, total: t.total, deposit: t.deposit,
      has_estimate: t.estimate, source: (h.get("referer") ?? "").slice(0, 200) || null,
    });
    const out = await storeOrder(insert, orderRef).catch((e) => ({ stored: false as const, ref, reason: e instanceof Error ? e.message : String(e) }));
    ref = out.ref;
    if (!out.stored) {
      // an order the database refused is never "received": the client tries again with the cart
      // still full, Sentry hears it (the ref only, never the client's details), and the atelier
      // gets an alert with what is needed to call back (CON-208, owner decision 3)
      console.error("[placeOrder] order not saved, client asked to retry:", ref, out.reason);
      await mailAtelier("unsaved", ref, lines, t, c);
      return { ok: false, errors: { unsaved: true } };
    }
    stored = true;
  }

  const message = orderMessage(ref, lines, t, c);
  // the atelier hears about it even when the database is not set up yet (local work without Supabase)
  await mailAtelier("order", ref, lines, t, c);

  return { ok: true, ref, stored, lines, totals: t, payment: c.payment, message };
}

/** best effort: a mail that fails is logged, never shown to the client */
async function mailAtelier(kind: "order" | "unsaved", ref: string, lines: CartLine[], t: Totals, c: Checkout) {
  const mail = emailSender();
  if (!mail) return;
  const b = await getBusiness();
  const m = orderEmail(kind, ref, lines, t, c);
  await mail.send({ to: b.email, ...m, replyTo: c.email || undefined })
    .catch((e) => console.error("[placeOrder] email failed:", kind, ref, e instanceof Error ? e.message : e));
}

/** a phone left in the checkout without sending: the atelier can call back */
export async function saveAbandoned(input: { phone: string; name?: string; summary: string }) {
  if (!hasDb() || !/^\+?[\d\s.-]{8,20}$/.test(input.phone)) return;
  // best effort: when limited, the atelier simply does not hear about this phone (CON-100)
  if (await limited("lead_rate", (await headers()).get("x-forwarded-for"))) return;
  await supabaseService().from("leads").insert({ kind: "abandoned", phone: input.phone.slice(0, 30), name: input.name?.slice(0, 80) || null, message: input.summary.slice(0, 1500) });
}

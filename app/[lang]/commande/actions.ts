"use server";
import { headers } from "next/headers";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { overLimit } from "@/lib/requests/rate";
import { getCatalogue, getPromotions, getShopSettings } from "@/lib/shop/data";
import { type CartLine, type Totals, allowedPayments, orderMessage, orderRef, totals, wentUp } from "@/lib/shop/order";
import { type Checkout, checkoutSchema } from "@/lib/shop/orderSchema";
import { priceLine } from "@/lib/shop/priceLine";
import { orderMoneyC } from "@/lib/shop/orderMoney";
import { clientOrderEmail, orderEmail, storeOrder } from "@/lib/shop/storeOrder";
import type { PaymentId } from "@/lib/shop/settings";
import { serviceConfigured } from "@/lib/server/privileged/configured";
import { insertShopOrder, saveLead, shopOrderRefByKey } from "@/lib/server/privileged/shopOrders";

export type PlaceResult =
  | { ok: true; ref: string; stored: boolean; lines: CartLine[]; totals: Totals; payment: PaymentId; message: string }
  | { ok: false; errors: Partial<Record<"name" | "phone" | "city" | "lines" | "server" | "payment" | "zone" | "gone" | "rate" | "unsaved" | "raised", true>>; /** with `raised`: what the order costs now */ total?: number };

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
  if (await overLimit("order_rate", h.get("x-forwarded-for"))) return { ok: false, errors: { rate: true } };
  const [{ products, unreadable }, settings, promotions] = await Promise.all([getCatalogue(), getShopSettings(), getPromotions(c.code)]);
  // the catalogue did not answer: a line missing from the stand-in is not "gone", so the client is asked to try again (CON-279)
  if (unreadable) return { ok: false, errors: { server: true } };
  // promotions are applied by priceFor, inside priceLine, at this moment (ADR 0006)
  const deal = { promotions, now: new Date(), code: c.code };
  const lines = c.lines.map((l) => priceLine(l as CartLine, products, settings, deal, c.lang)).filter((l): l is CartLine => !!l);
  // a piece, size or finish no longer sold is never dropped quietly: the client would pay for less than they chose (CON-99)
  if (lines.length !== c.lines.length) return { ok: false, errors: { gone: true } };
  if (!settings.zones.some((z) => z.id === c.zone)) return { ok: false, errors: { zone: true } };
  const t = totals(lines, c.zone, settings);
  if (!allowedPayments(settings, t.custom, c.zone).includes(c.payment)) return { ok: false, errors: { payment: true } };

  // more than the client saw: nothing is stored, they see the new total and agree to it first (CON-420).
  // Unless this attempt was stored already and its answer lost: they get that order back, not a second one.
  if (wentUp(t.total, c.seen) && !(c.key && serviceConfigured() && await shopOrderRefByKey(c.key))) {
    return { ok: false, errors: { raised: true }, total: t.total };
  }

  let ref = orderRef();
  let stored = false;
  let repeat = false;
  if (serviceConfigured()) {
    const insert = (r: string) => insertShopOrder({
      ref: r, payment_method: c.payment, lang: c.lang, customer_name: c.name, phone: c.phone, email: c.email || null,
      city: c.city, address: c.address || null, zone: c.zone, note: c.note || null,
      lines: lines as unknown as never, ...orderMoneyC(t),
      has_estimate: t.estimate, source: (h.get("referer") ?? "").slice(0, 200) || null,
      idempotency_key: c.key ?? null,
    });
    // the same attempt sent again (the first answer was lost on the way): the first order's ref (CON-393)
    const first = c.key ? () => shopOrderRefByKey(c.key!) : undefined;
    const out = await storeOrder(insert, orderRef, first).catch((e) => ({ stored: false as const, ref, reason: e instanceof Error ? e.message : String(e) }));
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
    repeat = "repeat" in out && !!out.repeat;
  }

  const message = orderMessage(ref, lines, t, c);
  // a repeat was mailed when it was first stored: the atelier and the client hear about it once
  if (!repeat) {
    // the atelier hears about it even when the database is not set up yet (local work without Supabase)
    await mailAtelier("order", ref, lines, t, c);
    if (stored && c.email) await mailClient(ref, lines, t, c, c.email);
  }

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

/** the client's own copy, with the link to the order (CON-297); best effort too */
async function mailClient(ref: string, lines: CartLine[], t: Totals, c: Checkout, to: string) {
  const mail = emailSender();
  if (!mail) return;
  const b = await getBusiness();
  await mail.send({ to, ...clientOrderEmail(ref, lines, t, c), replyTo: b.email })
    .catch((e) => console.error("[placeOrder] client email failed:", ref, e instanceof Error ? e.message : e));
}

/** a phone left in the checkout without sending: the atelier can call back */
export async function saveAbandoned(input: { phone: string; name?: string; summary: string }) {
  if (!serviceConfigured() || !/^\+?[\d\s.-]{8,20}$/.test(input.phone)) return;
  // best effort: when limited, the atelier simply does not hear about this phone (CON-100)
  if (await overLimit("lead_rate", (await headers()).get("x-forwarded-for"))) return;
  await saveLead({ kind: "abandoned", phone: input.phone.slice(0, 30), name: input.name?.slice(0, 80) || null, message: input.summary.slice(0, 1500) });
}

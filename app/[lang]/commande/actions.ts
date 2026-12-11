"use server";
import { headers } from "next/headers";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { clientIp, ipHash } from "@/lib/requests/submit";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import {
  type CartLine, type Totals, allowedPayments, checkoutSchema, mad, orderMessage, orderRef, priceLine, totals,
} from "@/lib/shop/order";
import type { PaymentId } from "@/lib/shop/settings";
import { supabaseService } from "@/lib/supabase/service";

export type PlaceResult =
  | { ok: true; ref: string; stored: boolean; lines: CartLine[]; totals: Totals; payment: PaymentId; message: string }
  | { ok: false; errors: Partial<Record<"name" | "phone" | "city" | "lines" | "server" | "payment" | "zone" | "gone" | "rate", true>> };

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
    for (let attempt = 0; attempt < 3 && !stored; attempt++) {
      const { error } = await sb.from("shop_orders").insert({
        ref, payment_method: c.payment, lang: c.lang, customer_name: c.name, phone: c.phone, email: c.email || null,
        city: c.city, address: c.address || null, zone: c.zone, note: c.note || null,
        lines: lines as unknown as never, subtotal: t.subtotal, delivery: t.delivery, total: t.total, deposit: t.deposit,
        has_estimate: t.estimate, source: (h.get("referer") ?? "").slice(0, 200) || null,
      });
      if (!error) stored = true;
      else if (error.code === "23505") ref = orderRef();
      else { console.error("[placeOrder] insert failed:", error.message); break; }
    }
  }

  const message = orderMessage(ref, lines, t, c);
  // the atelier hears about it even when the database is not set up yet
  const mail = emailSender();
  if (mail) {
    const b = await getBusiness();
    const rows = lines.map((l) => `${l.qty} × ${l.title} — ${l.detail} — ${mad(l.unit * l.qty)}${l.estimate ? " (estimation)" : ""}${l.promo ? ` (promo « ${l.promo.name} » : −${mad(l.promo.off * l.qty)}, prix catalogue ${mad((l.was ?? l.unit) * l.qty)})` : ""}${l.upload ? `\n   image : ${l.upload}` : ""}${l.config ? `\n   3D : /${c.lang}/configurateur?${l.config.query}` : ""}`).join("\n");
    const text = `Nouvelle commande ${ref}${stored ? "" : " (NON enregistrée en base)"}\n\n${c.name} — ${c.phone}${c.email ? ` — ${c.email}` : ""}\n${c.city}, ${c.address ?? ""}\nLivraison : ${c.zone} — Paiement : ${c.payment}\n\n${rows}\n\nTotal ${mad(t.total)} (livraison ${mad(t.delivery)})${t.deposit ? `, acompte ${mad(t.deposit)}` : ""}\n${c.note ? `\nNote : ${c.note}` : ""}`;
    await mail.send({ to: b.email, subject: `Commande ${ref} — ${mad(t.total)} — ${c.name}`, text, html: `<pre style="font:14px/1.5 system-ui">${text.replace(/[<>&]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[ch]!)}</pre>`, replyTo: c.email || undefined })
      .catch((e) => console.error("[placeOrder] email failed:", e instanceof Error ? e.message : e));
  }

  return { ok: true, ref, stored, lines, totals: t, payment: c.payment, message };
}

/** a phone left in the checkout without sending: the atelier can call back */
export async function saveAbandoned(input: { phone: string; name?: string; summary: string }) {
  if (!hasDb() || !/^\+?[\d\s.-]{8,20}$/.test(input.phone)) return;
  // best effort: when limited, the atelier simply does not hear about this phone (CON-100)
  if (await limited("lead_rate", (await headers()).get("x-forwarded-for"))) return;
  await supabaseService().from("leads").insert({ kind: "abandoned", phone: input.phone.slice(0, 30), name: input.name?.slice(0, 80) || null, message: input.summary.slice(0, 1500) });
}

"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { cmiConfig, cmiForm } from "@/lib/payments/cmi";
import { getShopSettings } from "@/lib/shop/data";
import { dueNow } from "@/lib/shop/dueNow";
import { ORDER_REF } from "@/lib/shop/order";
import { orderPageAllowed, readCardPayment } from "@/lib/server/privileged/orderPage";
import { SITE_URL } from "@/lib/site";

/** what the Pay button gets back: the signed form to post to CMI, or why there is none */
export type CardPayState =
  | { ok: true; action: string; fields: Record<string, string> }
  | { ok: false; error: "rate" | "gone" | "off" }
  | null;

const input = z.object({ ref: z.string().regex(ORDER_REF), lang: z.enum(["fr", "en"]) });

/**
 * Builds the signed CMI form when the client presses Pay, not when the page is drawn: CMI's form
 * carries the client's e-mail and phone, and the order page must not (CON-213). Everything is read
 * again here, so the amount is what is owed at the moment of paying (CON-221).
 */
export async function startCardPay(_prev: CardPayState, form: FormData): Promise<CardPayState> {
  const p = input.safeParse({ ref: form.get("ref"), lang: form.get("lang") });
  if (!p.success) return { ok: false, error: "gone" };
  const { ref, lang } = p.data;
  if (!(await orderPageAllowed(await headers()))) return { ok: false, error: "rate" };
  const cfg = cmiConfig();
  if (!cfg) return { ok: false, error: "off" };
  const [s, o] = await Promise.all([getShopSettings(), readCardPayment(ref)]);
  if (!o) return { ok: false, error: "gone" };
  if (o.payment !== "card" || !s.payments.card) return { ok: false, error: "off" };
  const due = dueNow({ total: o.total, deposit: o.deposit, paid: o.paid }).amount;
  if (due <= 0) return { ok: false, error: "gone" };
  const page = `${SITE_URL}/${lang}/commande/${ref}`;
  const { action, fields } = cmiForm(cfg, {
    oid: ref,
    // shop amounts are whole dirhams; CMI's helper takes centimes
    amountC: due * 100,
    lang,
    client: { name: o.name, email: o.email, phone: o.phone },
    urls: { ok: `${page}?paye=1`, fail: `${page}?paye=0`, callback: `${SITE_URL}/api/cmi/boutique`, shop: `${SITE_URL}/${lang}` },
  });
  return { ok: true, action, fields };
}

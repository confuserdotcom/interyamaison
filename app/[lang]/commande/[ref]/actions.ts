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
  const dueC = dueNow({ total: o.totalC, deposit: o.depositC, paid: o.paidC }).amount;
  if (dueC <= 0) return { ok: false, error: "gone" };
  // CMI posts the browser back, so it comes through a route that turns it into a GET of the page.
  // `avant`: what was recorded before this payment, so the page says "received" only once CMI's
  // signed confirmation has added to it, not because the browser came back (CON-225)
  const back = (r: "ok" | "echec") => `${SITE_URL}/api/cmi/boutique/retour?ref=${ref}&lang=${lang}&r=${r}&avant=${o.paidC}`;
  const { action, fields } = cmiForm(cfg, {
    oid: ref,
    amountC: dueC,
    lang,
    client: { name: o.name, email: o.email, phone: o.phone },
    urls: { ok: back("ok"), fail: back("echec"), callback: `${SITE_URL}/api/cmi/boutique`, shop: `${SITE_URL}/${lang}` },
  });
  return { ok: true, action, fields };
}

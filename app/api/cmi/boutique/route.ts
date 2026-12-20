import { CMI_ANSWER, cmiConfig, readCmiCallback } from "@/lib/payments/cmi";
import { shopPaymentAnswer } from "@/lib/payments/shopPayment";
import { recordShopCardPayment } from "@/lib/server/privileged/cardPayments";
import { logService } from "@/lib/server/privileged/serviceLog";

const text = (s: string, status = 200) => new Response(s, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * CMI calls this server to server after a card payment on a web-shop order
 * (shop_orders, oid = the order ref). Quote and order payments go through
 * /api/cmi/callback instead. The signature is checked; an approved payment is
 * recorded by record_shop_cmi_payment in one locked step, once per CMI
 * transaction id; only when it is written is the money taken (POSTAUTH).
 * Anything else takes nothing (CON-192, ADR 0018).
 */
export async function POST(req: Request) {
  const cfg = cmiConfig();
  if (!cfg) return text("off", 404);
  let body: Record<string, string>;
  try {
    const f = await req.formData();
    body = Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  } catch {
    return text(CMI_ANSWER.refuse, 400);
  }
  const r = readCmiCallback(cfg, body);
  const log = (detail: Record<string, string>) =>
    logService({ service: "cmi", direction: "in", kind: "payment", ok: false, detail });

  if (r.kind === "bad_signature") {
    await log({ reason: "bad_signature", shop: "1", oid: String(body.oid ?? "").slice(0, 64) });
    return text(CMI_ANSWER.refuse);
  }
  if (r.kind === "declined") {
    await log({ reason: "declined", shop: "1", oid: r.oid, code: String(body.ProcReturnCode ?? "").slice(0, 8) });
    return text(CMI_ANSWER.ack);
  }
  const res = shopPaymentAnswer(await recordShopCardPayment(r));
  if (res.outcome === "refused") await log({ reason: res.reason, shop: "1", oid: r.oid, amount_c: String(r.amountC) });
  // the money stays uncaptured; Sentry sees it so someone looks before the pre-authorisation lapses
  if (res.outcome === "fault") console.error("[cmi/boutique] payment not recorded, refused:", r.oid, res.reason);
  return text(res.answer);
}

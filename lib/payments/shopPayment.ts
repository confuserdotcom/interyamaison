import { CMI_ANSWER } from "./cmi";

/** what record_shop_cmi_payment answered (supabase-js rpc shape) */
export type ShopPaymentResult = { data: unknown; error: { message: string; details?: string | null } | null };

/** refusals the function raises on purpose; anything else is a database fault */
const REFUSALS = new Set(["not_found", "cancelled", "bad_amount", "over_left", "bad_external_id"]);

export type ShopPaymentAnswer =
  | { answer: typeof CMI_ANSWER.capture; outcome: "recorded" | "already" }
  | { answer: typeof CMI_ANSWER.refuse; outcome: "refused"; reason: string }
  | { answer: typeof CMI_ANSWER.refuse; outcome: "fault"; reason: string };

/**
 * CMI takes the money (POSTAUTH) only when the payment is written in the database. A refusal or a
 * database fault leaves the pre-authorisation uncaptured, so the client is never charged for a
 * payment the shop does not show (CON-192, ADR 0018).
 */
export function shopPaymentAnswer(r: ShopPaymentResult): ShopPaymentAnswer {
  if (!r.error && (r.data === "recorded" || r.data === "already")) return { answer: CMI_ANSWER.capture, outcome: r.data };
  if (r.error && REFUSALS.has(r.error.message)) return { answer: CMI_ANSWER.refuse, outcome: "refused", reason: r.error.message };
  return { answer: CMI_ANSWER.refuse, outcome: "fault", reason: r.error?.message ?? `unexpected answer: ${String(r.data)}` };
}

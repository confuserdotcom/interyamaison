import "server-only";
import { randomUUID } from "node:crypto";
import { RECEIPT_BUCKET, RECEIPT_MAX, RECEIPT_PATH, type ReceiptExt, isReceipt, receiptExt, receiptMime } from "@/lib/shop/receipts";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";
import { takeRate } from "./rateLimit";

/*
 * The payment receipts clients send from their order page (CON-298, ADR 0027), in a private bucket.
 *
 * The gate: the visitor is not signed in, the order reference is their key. The caller has checked
 * it against ORDER_REF. prepareReceipt() counts the tries per address and picks the path itself;
 * claimReceipt() keeps a file only when its bytes match its type, and the database refuses an order
 * that is cancelled, paid or paid another way. Nothing here writes a payment: a signed-in person
 * does, through confirm_shop_receipt. receiptLinks() is for the order's page in the admin, with rows
 * read with the person's own client.
 */

const PER_HOUR = 10;
export type ReceiptError = "invalid" | "rate" | "waiting" | "closed" | "failed";
export type PrepareReceipt = { ok: true; path: string; url: string; mime: string } | { ok: false; error: ReceiptError };

/** one signed upload link: the browser sends the bytes straight to storage */
export async function prepareReceipt(file: { name: string; size: number }, ipKey: string | null): Promise<PrepareReceipt> {
  if (!serviceConfigured()) return { ok: false, error: "failed" };
  const ext = typeof file?.name === "string" ? receiptExt(file.name) : null;
  if (!ext || typeof file.size !== "number" || file.size <= 0 || file.size > RECEIPT_MAX) return { ok: false, error: "invalid" };
  const allowed = await takeRate(`receipt:${ipKey ?? "unknown"}`, PER_HOUR).catch(() => null);
  if (allowed === null) return { ok: false, error: "failed" };
  if (!allowed) return { ok: false, error: "rate" };
  const path = `rcp/${randomUUID()}.${ext}`;
  const { data, error } = await supabaseService().storage.from(RECEIPT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "failed" };
  return { ok: true, path, url: data.signedUrl, mime: receiptMime(ext) };
}

/** the file is there: read it back, then tie it to the order */
export async function claimReceipt(ref: string, path: string): Promise<{ ok: true } | { ok: false; error: ReceiptError }> {
  if (!serviceConfigured() || !RECEIPT_PATH.test(path)) return { ok: false, error: "invalid" };
  const sb = supabaseService();
  const ext = path.slice(path.lastIndexOf(".") + 1) as ReceiptExt;
  const { data: blob, error } = await sb.storage.from(RECEIPT_BUCKET).download(path);
  if (error || !blob) return { ok: false, error: "failed" };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // a file no row points to is swept by the cron a day later: never removed here, so a second
  // press with a path already kept cannot take the receipt away
  if (!isReceipt(bytes, ext)) return { ok: false, error: "invalid" };
  const { error: e } = await sb.rpc("add_shop_receipt", { p_ref: ref, p_path: path, p_mime: receiptMime(ext), p_size: bytes.length });
  if (!e) return { ok: true };
  if (e.message === "one_waiting") return { ok: false, error: "waiting" };
  if (["not_found", "order_cancelled", "bad_method", "already_paid", "too_many"].includes(e.message)) return { ok: false, error: "closed" };
  console.error("[receipt] not kept", e.code, e.message);
  return { ok: false, error: "failed" };
}

/** links last an hour: long enough to look, short enough not to travel */
export async function receiptLinks(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const { data } = await supabaseService().storage.from(RECEIPT_BUCKET).createSignedUrls(paths, 3600);
  for (const v of data ?? []) if (v.path && v.signedUrl) out.set(v.path, v.signedUrl);
  return out;
}

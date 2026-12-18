import { EXTS, type Ext, extOf, sniff } from "@/lib/requests/files";

/** A payment receipt sent from the order page (CON-298): a photo, a screenshot or a PDF. */
export const RECEIPT_BUCKET = "receipts";
export const RECEIPT_MAX = 10 * 1024 * 1024;
export const RECEIPT_ACCEPT = ".jpg,.jpeg,.png,.webp,.heic,.pdf";
export const RECEIPT_PATH = /^rcp\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic|pdf)$/;

export type ReceiptExt = Exclude<Ext, "svg" | "dxf">;
/** what the file is, by its name; null when the order page does not take it */
export function receiptExt(name: string): ReceiptExt | null {
  const e = extOf(name);
  return e && e !== "svg" && e !== "dxf" ? e : null;
}
export const receiptMime = (e: ReceiptExt) => EXTS[e].mime;
export const isReceipt = (bytes: Uint8Array, e: ReceiptExt) => bytes.length > 0 && bytes.length <= RECEIPT_MAX && sniff(bytes, e);

/** what the order page knows of a receipt: never where the file is */
export type PageReceipt = { status: "waiting" | "confirmed" | "refused"; reason: string | null; at: string };

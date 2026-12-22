import "server-only";
import { cleanCopy } from "@/lib/gallery/publish";
import { sniff } from "@/lib/requests/files";

/**
 * The photo a client sends with their review (CON-387, ADR 0035). The browser already shrank it;
 * the server trusts none of that: it checks the size and the first bytes, then re-encodes it, so
 * what is kept, even privately, has no GPS position and no phone name.
 */

/** a phone photo the browser could not shrink is still accepted up to this size */
export const REVIEW_PHOTO_MAX = 6 * 1024 * 1024;

export type CleanPhoto = { body: Buffer; width: number; height: number };

/** "none" when no file was sent, "bad" for anything that is not a JPEG, PNG or WebP photo of a sane size */
export async function cleanReviewPhoto(file: { size: number; arrayBuffer(): Promise<ArrayBuffer> } | null): Promise<CleanPhoto | "none" | "bad"> {
  if (!file || file.size === 0) return "none";
  if (file.size > REVIEW_PHOTO_MAX) return "bad";
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!(sniff(bytes, "jpg") || sniff(bytes, "png") || sniff(bytes, "webp"))) return "bad";
  return cleanCopy(Buffer.from(bytes)).catch(() => "bad" as const);
}

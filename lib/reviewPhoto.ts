/**
 * Where a client's review photo lives (CON-387, ADR 0035): a random UUID name, WebP. The private
 * original is never addressed by the site; only the public copy of an approved review is.
 */

/** a stored review photo's name, private or public */
export const REVIEW_PHOTO_RE = /^[0-9a-f-]{36}\.webp$/;

/** the public bucket of approved photos' copies */
export const REVIEW_PHOTO_PUBLIC_BUCKET = "review-photos-public";

/** a public copy's address on the site; null for anything that is not one of ours */
export function reviewPhotoUrl(name: string | null | undefined, base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""): string | null {
  if (!name || !REVIEW_PHOTO_RE.test(name) || !base) return null;
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${REVIEW_PHOTO_PUBLIC_BUCKET}/${name}`;
}

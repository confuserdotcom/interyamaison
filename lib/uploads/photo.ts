/**
 * A client's own photo (a wall, an artwork, a drawing to make in neon): where it is
 * kept and how the site points to it (CON-209, ADR 0019).
 *
 * The `uploads` bucket is private. The site never hands out a storage address: it
 * points to `/api/photo/<path>`, which answers with a signed link that lasts a few
 * minutes. That one address works everywhere the photo travels (the studio link, the
 * cart, a saved design, the order, the e-mail, the admin) and never expires, while
 * the storage itself stays closed. The path is a date and a random UUID, so the
 * address cannot be guessed.
 *
 * Old rows and links carry the bucket's former public address; `photoRef` turns
 * them into the new one, so nothing already stored breaks.
 */

export const PHOTO_BUCKET = "uploads";
export const PHOTO_ROUTE = "/api/photo/";

/** a stored photo's path: the day it came in, a random UUID, the image type */
export const PHOTO_PATH_RE = /^\d{4}-\d{2}-\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/;

const LEGACY_RE = /^https:\/\/[\w.-]+\.supabase\.co\/storage\/v1\/object\/public\/uploads\/(.+)$/;

/** the site's address for a stored photo */
export const photoUrl = (path: string) => `${PHOTO_ROUTE}${path}`;

/** the storage path behind any address the site has ever used for a client's photo; null for anything else */
export function photoPath(ref: string | null | undefined): string | null {
  if (!ref) return null;
  const path = ref.startsWith(PHOTO_ROUTE) ? ref.slice(PHOTO_ROUTE.length) : ref.match(LEGACY_RE)?.[1];
  return path && PHOTO_PATH_RE.test(path) ? path : null;
}

/** a client's photo address in today's form, or null when it is not one of ours */
export function photoRef(ref: string | null | undefined): string | null {
  const path = photoPath(ref);
  return path ? photoUrl(path) : null;
}

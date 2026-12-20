import "server-only";
import { supabaseService } from "@/lib/supabase/service";
import { PHOTO_BUCKET, PHOTO_PATH_RE } from "@/lib/uploads/photo";
import { serviceConfigured } from "./configured";

/*
 * The private bucket of photos clients send from the studio ("I have a photo", CON-209, ADR 0019).
 *
 * The gate: the visitor is not signed in. Whoever holds a photo's address sees it, and the address
 * holds a random id nobody can guess or list. A path that does not look like one of ours is
 * refused here. Storing is limited per visitor by the caller (allowShared) and takes only bytes
 * that went through stripPhoto(), so no GPS position is ever kept.
 */

/** a signed link that lasts `seconds`; null when there is no such photo */
export async function signClientPhoto(path: string, seconds: number): Promise<string | null> {
  if (!PHOTO_PATH_RE.test(path) || !serviceConfigured()) return null;
  const { data, error } = await supabaseService().storage.from(PHOTO_BUCKET).createSignedUrl(path, seconds);
  return error || !data ? null : data.signedUrl;
}

/** keeps a cleaned photo under a fresh random path; null when storage is not set up or refused it */
export async function storeClientPhoto(mime: "image/jpeg" | "image/png" | "image/webp", clean: Buffer): Promise<string | null> {
  if (!serviceConfigured()) return null;
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const path = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseService().storage.from(PHOTO_BUCKET).upload(path, clean, { contentType: mime, upsert: false });
  if (error) { console.error("[vision] upload:", error.message); return null; }
  return path;
}

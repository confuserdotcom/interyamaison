import "server-only";
import { randomUUID } from "node:crypto";
import { unstable_cache } from "next/cache";
import sharp from "sharp";
import { REVIEW_PHOTO_PUBLIC_BUCKET as PUBLIC_BUCKET, REVIEW_PHOTO_RE } from "@/lib/reviewPhoto";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";

/*
 * Clients' review photos (CON-387, ADR 0035).
 *
 * The gate: the client is not signed in. A photo is stored here only after cleanReviewPhoto()
 * re-encoded it (no GPS, no phone name), and attached to a review only through
 * client_review_photo(token, ...), which checks the client's link and that the review still waits.
 * The private bucket has no storage policy: only this file reads, writes and signs it. A public
 * copy exists only while the review is approved and its author agreed (syncReviewPhoto, called by
 * the manager's decision behind requireCan("catalogue.write")), under another random name.
 */

const PRIVATE_BUCKET = "review-photos";

/**
 * Whether the database has the photo columns yet (20261231000087_review_photos.sql). The code may
 * ship before the owner says yes to that migration: until then every review keeps working as
 * before, without a photo, a typo fix or the asks list. Checked at most every five minutes.
 */
export const reviewPhotosReady = unstable_cache(
  async (): Promise<boolean> => {
    if (!serviceConfigured()) return false;
    const { error } = await supabaseService().from("reviews").select("photo, client_text").limit(0);
    return !error;
  },
  ["review-photos-ready"],
  { revalidate: 300 },
);

const ok = (names: (string | null | undefined)[]) => names.filter((n): n is string => !!n && REVIEW_PHOTO_RE.test(n));

/** keeps a cleaned photo in the private bucket; its new name, or null */
export async function storeReviewPhoto(body: Buffer): Promise<string | null> {
  if (!serviceConfigured()) return null;
  const name = `${randomUUID()}.webp`;
  const { error } = await supabaseService().storage.from(PRIVATE_BUCKET).upload(name, body, { contentType: "image/webp", upsert: false });
  if (error) { console.error("[reviewPhotos] store:", error.message); return null; }
  return name;
}

/** removes private photos; a file already gone is fine */
export async function removeReviewPhotos(names: (string | null | undefined)[]): Promise<void> {
  const list = ok(names);
  if (!list.length || !serviceConfigured()) return;
  await supabaseService().storage.from(PRIVATE_BUCKET).remove(list).catch(() => undefined);
}

/**
 * Attaches the photo (or none) to the review of the link's order. Returns the error code the
 * database gave, or the replaced name so the caller deletes that file.
 */
export async function attachReviewPhoto(token: string, name: string | null): Promise<{ replaced: string | null } | { error: string }> {
  if (!serviceConfigured()) return { error: "other" };
  const { data, error } = await supabaseService().rpc("client_review_photo", { p_token: token, p_photo: name });
  return error ? { error: error.message } : { replaced: (data as string | null) ?? null };
}

/** short signed links for the admin, by private name */
export async function signReviewPhotos(names: (string | null | undefined)[], seconds = 600): Promise<Map<string, string>> {
  const list = ok(names);
  const out = new Map<string, string>();
  if (!list.length || !serviceConfigured()) return out;
  const { data } = await supabaseService().storage.from(PRIVATE_BUCKET).createSignedUrls(list, seconds);
  for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  return out;
}

/**
 * Makes the public copy match the review: one while it is approved, published and has a photo;
 * none otherwise. Safe to run again. False when something failed (the next decision retries).
 */
export async function syncReviewPhoto(id: string): Promise<boolean> {
  if (!serviceConfigured() || !(await reviewPhotosReady().catch(() => false))) return true;
  const sb = supabaseService();
  const { data: r, error } = await sb.from("reviews").select("status, publish, text, photo, photo_public").eq("id", id).maybeSingle();
  if (error || !r) return false;
  const wanted = r.status === "approved" && r.publish && !!r.text && !!r.photo;
  if (!wanted && r.photo_public) {
    const { error: e } = await sb.from("reviews").update({ photo_public: null, photo_w: null, photo_h: null }).eq("id", id).eq("photo_public", r.photo_public);
    if (e) return false;
    await sb.storage.from(PUBLIC_BUCKET).remove([r.photo_public]).catch(() => undefined);
    return true;
  }
  if (!wanted || r.photo_public) return true;
  const { data: file } = await sb.storage.from(PRIVATE_BUCKET).download(r.photo!);
  if (!file) return false;
  const body = Buffer.from(await file.arrayBuffer());
  const meta = await sharp(body).metadata().catch(() => null);
  if (!meta?.width || !meta.height) return false;
  const name = `${randomUUID()}.webp`;
  const { error: up } = await sb.storage.from(PUBLIC_BUCKET).upload(name, body, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (up) return false;
  // only if nobody made one meanwhile; otherwise ours goes away
  const { data: set } = await sb.from("reviews").update({ photo_public: name, photo_w: meta.width, photo_h: meta.height })
    .eq("id", id).is("photo_public", null).eq("status", "approved").select("id");
  if (!set?.length) await sb.storage.from(PUBLIC_BUCKET).remove([name]).catch(() => undefined);
  return true;
}

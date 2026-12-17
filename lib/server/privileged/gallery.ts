import "server-only";
import { GALLERY_BUCKET } from "@/lib/gallery/words";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The public bucket of the photos of finished pieces shown on the site.
 *
 * The gate: a photo is put here by a team member behind requireCan("sales.write")
 * (orders/galleryActions.ts), and taken away by them or by the client on their own link
 * (suivi/[token]/actions.ts), with the names the database gave. Only clean copies go in:
 * cleanCopy() has removed the GPS position and the phone's name. Names are our own random ones;
 * anything else is refused here.
 */

const NAME = /^[0-9a-f-]{36}\.webp$/;

/** false when the copy could not be stored */
export async function putPublicPhoto(name: string, body: Buffer): Promise<boolean> {
  if (!NAME.test(name)) return false;
  const { error } = await supabaseService().storage.from(GALLERY_BUCKET)
    .upload(name, body, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  return !error;
}

/** removes public copies; a file already gone is fine */
export async function removePublicPhotos(names: string[]): Promise<void> {
  const ok = names.filter((n) => NAME.test(n));
  if (!ok.length) return;
  await supabaseService().storage.from(GALLERY_BUCKET).remove(ok).catch(() => undefined);
}

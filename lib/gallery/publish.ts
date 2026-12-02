import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { BUCKET } from "@/lib/production/photos";
import { supabaseService } from "@/lib/supabase/service";
import { GALLERY_BUCKET } from "./words";

/**
 * The public copy of a private photo: turned upright, 1600 px on the long side at most, WebP.
 * sharp drops EXIF (the GPS of the client's home, the phone's name) unless told to keep it.
 */
export async function cleanCopy(original: Buffer): Promise<{ body: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(original, { failOn: "error" })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer({ resolveWithObject: true });
  return { body: data, width: info.width, height: info.height };
}

/** reads the private original and puts its clean copy in the public bucket; null when either step fails */
export async function putCopy(privatePath: string): Promise<{ path: string; width: number; height: number } | null> {
  const sb = supabaseService();
  const { data: file, error } = await sb.storage.from(BUCKET).download(privatePath);
  if (error || !file) return null;
  const copy = await cleanCopy(Buffer.from(await file.arrayBuffer())).catch(() => null);
  if (!copy) return null;
  const path = `${randomUUID()}.webp`;
  const up = await sb.storage.from(GALLERY_BUCKET).upload(path, copy.body, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  return up.error ? null : { path, width: copy.width, height: copy.height };
}

/** removes public copies; a file already gone is fine */
export async function dropCopies(paths: string[]): Promise<void> {
  const ok = paths.filter((p) => /^[0-9a-f-]{36}\.webp$/.test(p));
  if (!ok.length) return;
  await supabaseService().storage.from(GALLERY_BUCKET).remove(ok).catch(() => undefined);
}

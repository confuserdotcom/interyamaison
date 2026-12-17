import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { putPublicPhoto } from "@/lib/server/privileged/gallery";
import { readWorkFile } from "@/lib/server/privileged/workFiles";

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
  const original = await readWorkFile(privatePath);
  if (!original) return null;
  const copy = await cleanCopy(original).catch(() => null);
  if (!copy) return null;
  const path = `${randomUUID()}.webp`;
  return (await putPublicPhoto(path, copy.body)) ? { path, width: copy.width, height: copy.height } : null;
}

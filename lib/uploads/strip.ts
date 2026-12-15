import "server-only";
import sharp from "sharp";

/**
 * A phone photo carries the place it was taken (GPS), the phone model and the time
 * in its metadata. Re-encoding through sharp drops all of it (sharp keeps none
 * unless asked) while turning the picture the way the phone meant it (CON-209).
 * The same format comes out, so the stored file still matches its type.
 */
export async function stripPhoto(bytes: Buffer, mime: "image/jpeg" | "image/png" | "image/webp"): Promise<Buffer> {
  const img = sharp(bytes, { failOn: "error" }).rotate();
  if (mime === "image/png") return img.png().toBuffer();
  if (mime === "image/webp") return img.webp({ quality: 90 }).toBuffer();
  return img.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

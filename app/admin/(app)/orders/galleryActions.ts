"use server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { publishGalleryPhoto, setGalleryOk as setOkCmd, unpublishGalleryPhoto } from "@/lib/admin/commands/orders/gallery";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";

/* "Nos réalisations" on the order page, on the orders.*_photo and set_gallery_ok commands (CON-330). */

const NUMBER = /^C-\d{4}-\d{4,}$/;
const num = (n: string) => (NUMBER.test(n) ? n : undefined);

/** what the client said about showing photos of their piece on the site */
export async function setGalleryOk(orderId: string, ok: boolean, number: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(setOkCmd, { order: orderId, ok, number: num(number) }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, fr("Cette commande n'existe plus.")) };
}

/** a clean copy of the photo goes on the site, with its captions */
export async function publishPhoto(photoId: string, captionFr: string, captionEn: string, number: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(publishGalleryPhoto, { photo: photoId, captionFr: String(captionFr ?? ""), captionEn: String(captionEn ?? ""), number: num(number) }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, fr("Cette photo n'existe plus.")) };
}

/** takes one photo off the site */
export async function unpublishPhoto(photoId: string, number: string): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(unpublishGalleryPhoto, { photo: photoId, number: num(number) }, await commandCtx());
  return o.ok ? {} : { error: screenMessage(o, fr("Cette photo n'existe plus.")) };
}

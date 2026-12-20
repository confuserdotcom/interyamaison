import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { putCopy } from "@/lib/gallery/publish";
import { caption } from "@/lib/gallery/words";
import { removePublicPhotos } from "@/lib/server/privileged/gallery";
import { refusedBy } from "../said";
import { type Ctx, command } from "../types";

/* "Nos réalisations": photos of delivered pieces on the public site, only with the client's yes. */

const NUMBER = z.string().regex(/^C-\d{4}-\d{4,}$/);

/** the gallery's own refusals, then the common ones */
function galleryRefused(e: { message?: string; code?: string; details?: string } | null) {
  switch (e?.message) {
    case "no_consent": return { ok: false as const, invalid: fr("Le client n'a pas encore dit oui pour le site.") };
    case "not_delivered": return { ok: false as const, invalid: fr("Seule une commande livrée peut aller dans « Nos réalisations ».") };
    case "already_published": return { ok: false as const, conflict: fr("Cette photo est déjà sur le site.") };
    case "bad_photo": return { ok: false as const, failed: fr("La copie pour le site n'est pas arrivée. Réessayez.") };
    case "bad_answer": return { ok: false as const, invalid: fr("Choisissez oui ou non.") };
  }
  return refusedBy(e);
}

function refreshGallery(ctx: Ctx, number?: string) {
  ctx.refresh.tag("gallery");
  if (number) ctx.refresh.path(`/admin/orders/${number}`);
}

/** what the client said about showing their piece on the site; a no takes its photos off. Rung "undo" */
export const setGalleryOk = command<{ order: string; ok: boolean; number?: string }, { order: string; ok: boolean }>({
  name: "orders.set_gallery_ok",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Noter si le client accepte ses photos sur le site", en: "Record whether the client allows their photos on the site" },
  input: z.object({ order: z.uuid(), ok: z.boolean(), number: NUMBER.optional() }),
  async run(ctx, { order, ok, number }) {
    const { data, error } = await ctx.sb.rpc("set_gallery_ok", { p_order: order, p_ok: ok });
    if (error) return galleryRefused(error);
    await removePublicPhotos(data ?? []);
    refreshGallery(ctx, number);
    return { ok: true, value: { order, ok } };
  },
});

/** a clean copy of the photo goes on the public site with its captions. Rung "tap": it publishes */
export const publishGalleryPhoto = command<{ photo: string; captionFr: string; captionEn: string; number?: string }, { photo: string }>({
  name: "orders.publish_photo",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Mettre une photo dans « Nos réalisations »", en: "Put a photo in the public gallery" },
  input: z.object({ photo: z.uuid(), captionFr: z.string().max(400), captionEn: z.string().max(400), number: NUMBER.optional() }),
  async run(ctx, { photo, captionFr, captionEn, number }) {
    // read through the team's own rights first: the service key below only ever touches this file
    const { data: ph } = await ctx.sb.from("order_photos").select("id, path, orders!inner(status, gallery_ok)").eq("id", photo).maybeSingle();
    if (!ph) return { ok: false, conflict: fr("Cette photo n'existe plus.") };
    const o = ph.orders as unknown as { status: string; gallery_ok: boolean | null };
    if (o.status !== "delivered" && o.status !== "done") return galleryRefused({ message: "not_delivered" });
    if (o.gallery_ok !== true) return galleryRefused({ message: "no_consent" });
    const copy = await putCopy(ph.path);
    if (!copy) return { ok: false, failed: fr("La photo n'a pas pu être préparée pour le site. Réessayez.") };
    const { error } = await ctx.sb.rpc("publish_gallery_photo", {
      p_photo: ph.id, p_path: copy.path, p_width: copy.width, p_height: copy.height,
      p_caption_fr: caption(captionFr) as string, p_caption_en: caption(captionEn) as string,
    });
    if (error) {
      await removePublicPhotos([copy.path]);
      return galleryRefused(error);
    }
    refreshGallery(ctx, number);
    return { ok: true, value: { photo } };
  },
});

/** one photo taken off the public site. Rung "tap": it changes what the public sees */
export const unpublishGalleryPhoto = command<{ photo: string; number?: string }, { photo: string }>({
  name: "orders.unpublish_photo",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Retirer une photo de « Nos réalisations »", en: "Take a photo off the public gallery" },
  input: z.object({ photo: z.uuid(), number: NUMBER.optional() }),
  async run(ctx, { photo, number }) {
    const { data, error } = await ctx.sb.rpc("unpublish_gallery_photo", { p_photo: photo });
    if (error) return galleryRefused(error);
    if (data) await removePublicPhotos([data]);
    refreshGallery(ctx, number);
    return { ok: true, value: { photo } };
  },
});

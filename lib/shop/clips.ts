import type { CategoryId } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

/**
 * Short films of the atelier making a piece (CON-390): glass cut, edges polished, the LED switched
 * on. Shown on product pages under the gallery. Each one is muted, loops, has a poster and weighs
 * under CLIP_BUDGET (checked in clips.test.ts against the file in public/).
 *
 * Empty until the owner films them (shot list in the photo-shoot brief, CON-375): with no clip for
 * a category the slot renders nothing at all, never a placeholder. To add one, put the files in
 * public/atelier/ and a line here, for example:
 *   miroirs: [{ video: "/atelier/miroir-coupe.mp4", poster: "/atelier/miroir-coupe.webp", w: 1080, h: 1350,
 *     caption: { fr: "La coupe du verre, à l’atelier d’Oujda", en: "Cutting the glass, in the Oujda atelier" } }],
 */
export type Clip = { video: string; poster: string; w: number; h: number; caption: Record<Locale, string> };

export const CLIP_BUDGET = 1024 * 1024;

export const CLIPS: Partial<Record<CategoryId, Clip[]>> = {};

/** the clips for a piece, at most three, so the page stays light */
export const clipsFor = (category: CategoryId, all: Partial<Record<CategoryId, Clip[]>> = CLIPS) => (all[category] ?? []).slice(0, 3);

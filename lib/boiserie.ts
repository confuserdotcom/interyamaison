import type { Product } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";

/**
 * A wall in wood as the visitor composes it on the page (components/boiserie/Composer.tsx): an entrance
 * or a TV wall, its panels, its wood, the mirror in it. No price is worked out here: the atelier prices
 * each wall by hand, so the request goes to it in words (`wallText`).
 */
export const works = ["entree", "tv"] as const;
export const panels = ["slats", "smooth", "frames"] as const;
export const woods = ["walnut", "oak", "white", "black"] as const;
export const mirrorShapes = ["round", "arch", "capsule", "organic", "none"] as const;
export type Work = (typeof works)[number];
export type Panel = (typeof panels)[number];
export type Wood = (typeof woods)[number];
export type MirrorShape = (typeof mirrorShapes)[number];

export type Wall = { work: Work; panel: Panel; wood: Wood; mirror: MirrorShape; unit: boolean; width: number };

/** the widths offered, in cm; anything else is said in the message */
export const WIDTHS: Record<Work, { min: number; max: number; start: number }> = {
  entree: { min: 100, max: 300, start: 200 },
  tv: { min: 200, max: 420, start: 320 },
};
export const WIDTH_STEP = 10;

export const START: Wall = { work: "entree", panel: "slats", wood: "walnut", mirror: "round", unit: true, width: WIDTHS.entree.start };

/** another kind of wall: what was chosen stays, the width goes to what suits it when it no longer fits */
export function withWork(w: Wall, work: Work): Wall {
  const { min, max, start } = WIDTHS[work];
  return { ...w, work, width: w.width < min || w.width > max || w.work !== work ? start : w.width };
}

const words = {
  fr: {
    works: { entree: "Entrée", tv: "Mur TV" },
    panels: { slats: "Tasseaux", smooth: "Panneaux lisses", frames: "Moulures" },
    woods: { walnut: "Noyer", oak: "Chêne", white: "Blanc laqué", black: "Noir mat" },
    mirrors: { round: "Rond", arch: "Arche", capsule: "Capsule", organic: "Organique", none: "Sans miroir" },
    unit: { entree: "Console suspendue", tv: "Meuble bas suspendu" },
    text: (l: string[]) => `Bonjour Interya ! Je voudrais un prix pour ce mur en bois : ${l.join(", ")}.`,
    mirror: (m: string) => `miroir ${m.toLocaleLowerCase("fr")}`,
    without: "sans meuble", wide: (n: number) => `${n} cm de large`, kept: (m: string) => ` J’ai déjà choisi : ${m}.`,
  },
  en: {
    works: { entree: "Entrance", tv: "TV wall" },
    panels: { slats: "Slats", smooth: "Smooth panels", frames: "Mouldings" },
    woods: { walnut: "Walnut", oak: "Oak", white: "White lacquer", black: "Matt black" },
    mirrors: { round: "Round", arch: "Arch", capsule: "Capsule", organic: "Organic", none: "No mirror" },
    unit: { entree: "Floating console", tv: "Floating low unit" },
    text: (l: string[]) => `Hello Interya! I would like a price for this wood wall: ${l.join(", ")}.`,
    mirror: (m: string) => `${m.toLocaleLowerCase("en")} mirror`,
    without: "no furniture", wide: (n: number) => `${n} cm wide`, kept: (m: string) => ` I have already chosen: ${m}.`,
  },
};
export const wallWords = (lang: Locale) => words[lang];

/** the wall in one sentence, as the atelier receives it; `kept`: the mirrors already in the order */
export function wallText(w: Wall, lang: Locale, kept: string[] = []): string {
  const t = words[lang];
  const list = [
    t.works[w.work], t.wide(w.width), t.panels[w.panel], t.woods[w.wood],
    // a TV wall shows a screen where an entrance has its mirror
    ...(w.work === "tv" ? [] : [w.mirror === "none" ? t.mirrors.none : t.mirror(t.mirrors[w.mirror])]),
    w.unit ? t.unit[w.work] : t.without,
  ].map((x, i) => (i ? x.charAt(0).toLocaleLowerCase(lang) + x.slice(1) : x));
  return t.text(list) + (kept.length ? t.kept(kept.join(", ")) : "");
}

/** the composer's shape nearest to a mirror sold in the shop, from its 3D link */
export function shapeOf(p: Pick<Product, "config">): MirrorShape {
  const s = new URLSearchParams(p.config?.query ?? "").get("s");
  if (s === "arch" || s === "capsule") return s;
  return s === "organic" || s === "wavy" ? "organic" : "round";
}

/** where a mirror buyer goes to see it in a wood wall; the composer reads it on arrival */
export const dressUrl = (lang: Locale, shape: MirrorShape) => `/${lang}?miroir=${shape}#entree`;
/** the same, when the composer is already on the page */
export const DRESS_EVENT = "interya:dress";
/** the wood picked on the pictures above, taken to the composer */
export const WOOD_EVENT = "interya:wood";
export const readWood = (v: unknown): Wood | null => ((woods as readonly unknown[]).includes(v) ? (v as Wood) : null);
export const readShape = (v: unknown): MirrorShape | null => (mirrorShapes as readonly unknown[]).includes(v) ? (v as MirrorShape) : null;

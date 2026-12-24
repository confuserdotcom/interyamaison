import type { Product } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";
import { type MirrorShape, type Panel, type Wall, type Wood, type Work, mirrorShapes, panels, woods, works } from "./options";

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
/** a piece or a style picked on the pictures of the page (components/looks/WallLink.tsx) */
export const WALL_EVENT = "interya:wall";
export const readPick = (v: unknown): { work?: Work; panel?: Panel } => {
  const p = (v ?? {}) as { work?: unknown; panel?: unknown };
  return { ...((works as readonly unknown[]).includes(p.work) ? { work: p.work as Work } : {}), ...((panels as readonly unknown[]).includes(p.panel) ? { panel: p.panel as Panel } : {}) };
};
export const readWood = (v: unknown): Wood | null => ((woods as readonly unknown[]).includes(v) ? (v as Wood) : null);
export const readShape = (v: unknown): MirrorShape | null => ((mirrorShapes as readonly unknown[]).includes(v) ? (v as MirrorShape) : null);

const STUDIO_STYLE: Partial<Record<Wall["panel"], string>> = { slats: "slats", smooth: "panel", screen: "screen" };
const STUDIO_WOODS: readonly Wood[] = ["oak", "walnut", "black", "white"];
/** the wall's panel in the 3D studio, when the studio can draw it (lib/shop/pieces.ts): null for furniture, other styles and finishes */
export function studioUrl(w: Wall, lang: Locale): string | null {
  const style = STUDIO_STYLE[w.panel];
  if (!style || !STUDIO_WOODS.includes(w.wood) || !(w.work === "mur" || w.work === "entree")) return null;
  const q = new URLSearchParams({ type: "wood", style, wood: w.wood, w: String(Math.min(400, w.width)), h: String(Math.min(280, w.height)) });
  if (style === "slats" && w.light.includes("top")) q.set("led", "1");
  return `/${lang}/configurateur?${q}`;
}

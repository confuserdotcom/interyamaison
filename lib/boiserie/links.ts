import type { Product } from "@/lib/shop/catalog";
import type { Locale } from "@/lib/site";
import { MIRROR_CM, footOf, madeCode } from "./made";
import { layout } from "./layout";
import { type Room, type MirrorShape, type Panel, type Wall, type Wood, type Work, familyOf, mirrorShapes, panels, woods, works } from "./options";

/** the composer's shape nearest to a mirror sold in the shop, from its 3D link */
export function shapeOf(p: Pick<Product, "config">): MirrorShape {
  const s = new URLSearchParams(p.config?.query ?? "").get("s");
  if (s === "arch" || s === "capsule" || s === "halfmoon" || s === "rect" || s === "drop" || s === "cloud") return s;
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

/** the studio's plain wood wall nearest to a style and a finish: what an old reader of the address would draw */
export const nearStyle = (panel: Panel) => (panel === "slats" ? "slats" : panel === "screen" ? "screen" : "panel");
export const nearWood = (id: Wood) => {
  const f = familyOf(id);
  if (id === "black") return "black";
  return f === "walnuts" ? "walnut" : f === "oaks" || f === "greys" || f === "fabrics" ? "oak" : f === "lights" || f === "marbles" ? "white" : "black";
};
const STUDIO_ROOM: Record<Room, string> = { salon: "living", entree: "hall", chambre: "bedroom", bureau: "office", enfant: "bedroom", bain: "bath", cuisine: "living" };

/** the studio address of a composed piece, without the page: the wood, and the mirror hung on it when it has one */
export function studioAddress(w: Wall): string {
  const q = new URLSearchParams({ type: "wood", style: nearStyle(w.panel), wood: nearWood(w.wood), w: String(w.width), h: String(w.height), made: madeCode(w), r: STUDIO_ROOM[w.room] });
  if (w.light.includes("top")) q.set("led", "1");
  // the usual wall is 6 m by 3 m: a wider piece gets the wall it needs
  if (w.width > 580) q.set("ww", String(w.width + 40));
  q.set("x", "0"); q.set("y", String(footOf(w)));
  const at = w.mirror !== "none" && layout(w).props.find((p) => p.kind === "mirror");
  if (w.mirror !== "none" && at) {
    const m = MIRROR_CM[w.mirror];
    q.append("more", new URLSearchParams({ s: m.s, w: String(m.w), h: String(m.h), f: "none", l: w.light.includes("around") ? "back" : "none", m: "wall", x: "0", y: String(Math.round(at.y - m.h / 2)) }).toString());
  }
  return q.toString();
}

/** the composed piece in the 3D studio, exactly as it was drawn: its storage, its finish, its mirror (CON-457) */
export const studioUrl = (w: Wall, lang: Locale): string => `/${lang}/configurateur?${studioAddress(w)}`;

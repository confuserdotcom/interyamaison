import { MIRROR_CM, START, TV_RANGE, WORKS, type Panel, type Wall, type Wood, type Work, cores, familyOf, lights, materials, openings, panels, rooms, storages, woods, works } from "./options";
import { readItems, writeItems } from "./items";
import { choose } from "./rules";

export { MIRROR_CM };

/**
 * A composed wall in the 3D studio (CON-457): the whole choice in one short word that travels in the
 * studio address beside the size, "tv.salon.slats.veneer.walnut.standard.groove.drawers_soft.top_under.1".
 * The mirror is not in it: in 3D it is a piece of its own, hung on the wood.
 * The television and the pieces the visitor moved come last, and only when there are any, so an older link reads as before.
 */
export function madeCode(w: Wall): string {
  return [w.work, w.room, w.panel, w.material, w.wood, w.core, w.opening, w.storage.join("_"), w.light.filter((l) => l !== "around").join("_"), w.unit ? 1 : 0,
    ...(w.tv || w.items ? [w.tv ?? ""] : []), ...(w.items ? [writeItems(w.items)] : [])].join(".");
}

/** the same piece in another finish: what a product's page writes beside the code */
export const withFinish = (code: string | null, wood: string | null) => (code && wood && (woods as readonly string[]).includes(wood) ? code.split(".").map((v, i) => (i === 4 ? wood : v)).join(".") : code);

/** the wall a code and a size say, brought back to what can be made; null when it is not one */
export function readMade(code: string | null | undefined, width: number, height: number): Wall | null {
  if (!code || code.length > 400) return null;
  const [work, room, panel, material, wood, core, opening, storage = "", light = "", unit = "1", tv = "", items] = code.split(".");
  if (!(works as readonly string[]).includes(work)) return null;
  const one = <T extends string>(list: readonly T[], v: string | undefined, d: T): T => (list.includes(v as T) ? (v as T) : d);
  const many = <T extends string>(list: readonly T[], v: string) => { const ids = v.split("_"); return list.filter((x) => ids.includes(x)); };
  const info = WORKS[work as Work], inches = Math.round(Number(tv));
  return choose({ ...START, mirror: "none" }, {
    work: work as Work, room: one(rooms, room, info.rooms[0]), panel: one(panels, panel, info.panel), material: one(materials, material, START.material),
    wood: one(woods, wood, START.wood), core: one(cores, core, "standard"), opening: one(openings, opening, "groove"),
    storage: many(storages, storage), light: many(lights, light), unit: unit !== "0", width, height,
    tv: work === "tv" && inches >= TV_RANGE[0] && inches <= TV_RANGE[1] ? inches : null, items: items === undefined ? null : readItems(items),
  }).wall;
}

/** cm from the floor to the foot of the piece: a basin unit hangs with its top at 85 cm, everything else reaches the floor */
export const footOf = (w: Pick<Wall, "work" | "height">) => (w.work === "vasque" ? 85 - Math.min(w.height, 80) : 0);

/** the studio's plain wood wall nearest to a style and a finish: what an old reader of the address would draw */
export const nearStyle = (panel: Panel) => (panel === "slats" ? "slats" : panel === "screen" ? "screen" : "panel");
export const nearWood = (id: Wood) => {
  const f = familyOf(id);
  if (id === "black") return "black";
  return f === "walnuts" ? "walnut" : f === "oaks" || f === "greys" || f === "fabrics" ? "oak" : f === "lights" || f === "marbles" ? "white" : "black";
};

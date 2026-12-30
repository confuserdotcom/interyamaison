import type { Why } from "./words";
import { addItem, follow, hasUnitFronts as hasFronts, isFree, itemsOf, refit } from "./items";
import {
  FAMILIES, MIRROR_CM, SLIDE_MIN, START, START_LIGHTS, STEP, TV_RANGE, TV_START, WORKS, type Core, type Light, type Material, type MirrorShape, type Opening, type Panel, type Room, type Storage, type Wall, type Wood, type Work,
  cores, familyOf, lights, materials, mirrorShapes, openings, panels, rooms, storages, woods, works, panelForTv, tvMin,
} from "./options";

/** the choices the owner switched off (lib/shop/options.ts), as ids per list; none by default */
export type WallOff = { work: readonly string[]; panel: readonly string[]; material: readonly string[]; wood: readonly string[]; storage: readonly string[]; opening: readonly string[] };
export const NO_WALL_OFF: WallOff = { work: [], panel: [], material: [], wood: [], storage: [], opening: [] };

/** not made by the atelier (the owner, 2026-12-30): doors of any kind, soft-close runners, push openings. Never offered, and dropped from an old link */
export const GONE = { storage: ["doors", "slides", "glass", "mirrored", "soft"], opening: ["push"] } as const satisfies Partial<Record<Key, readonly string[]>>;

type Values = { work: Work; room: Room; panel: Panel; material: Material; wood: Wood; core: Core; storage: Storage; opening: Opening; light: Light; mirror: MirrorShape };
export type Key = keyof Values;
const ALL: { [K in Key]: readonly Values[K][] } = { work: works, room: rooms, panel: panels, material: materials, wood: woods, core: cores, storage: storages, opening: openings, light: lights, mirror: mirrorShapes };

export const isWet = (w: Pick<Wall, "room" | "work">) => w.room === "bain" || w.room === "cuisine" || w.work === "vasque" || w.work === "cuisine";
/** whether something in it opens */
export const opens = (w: Pick<Wall, "storage" | "work" | "unit">) => holds(w) && w.storage.some((s) => (["doors", "slides", "glass", "mirrored", "drawers"] as Storage[]).includes(s));
/** whether there is a piece of furniture to put storage in: a dressed wall may be left bare */
export const holds = (w: Pick<Wall, "work" | "unit">) => !WORKS[w.work].unit || w.unit;

/** null when `value` can be made with the rest of the wall, else the reason */
export function why<K extends Key>(w: Wall, key: K, value: Values[K]): Why | null {
  const info = WORKS[w.work];
  switch (key) {
    case "room": return info.rooms.includes(value as Room) ? null : "room";
    case "panel": {
      const p = value as Panel;
      if (w.work === "separation") return p === "slats" || p === "screen" || p === "smooth" ? null : "divider";
      if (p === "textile") return !(w.work === "mur" || w.work === "lit") ? "textileWork" : isWet(w) ? "textileWet" : null;
      if (p === "screen") return w.work === "entree" || w.work === "mur" || w.work === "tv" || w.work === "lit" ? null : "screenWork";
      if (p === "dado") return w.work === "mur" || w.work === "entree" ? null : "wallOnly";
      return null;
    }
    case "material": {
      const m = value as Material;
      if (w.panel === "textile") return m === "fabric" ? null : "onlyFabric";
      if (m === "fabric") return "fabric";
      return m === "solid" && isWet(w) ? "solidWet" : null;
    }
    case "wood": {
      const f = familyOf(value as Wood);
      if (!FAMILIES[w.material].includes(f)) return f === "fabrics" ? "fabric" : "place";
      return f === "marbles" && !["smooth", "geo", "dado"].includes(w.panel) ? "marble" : null;
    }
    case "core": return value === "standard" && isWet(w) ? "hydro" : null;
    case "storage": {
      const s = value as Storage;
      if (!info.storage.includes(s)) return "place";
      if (!holds(w) && s !== "niches" && s !== "shelves") return "unit";
      if (s === "slides" && w.width < SLIDE_MIN) return "slides";
      return s === "soft" && !opens(w) ? "soft" : null;
    }
    case "light": {
      const l = value as Light;
      if (l === "around") return w.mirror !== "none" && (w.work === "entree" || w.work === "vasque") ? null : "light";
      if (l === "niches") return w.work === "niche" || w.storage.some((s) => s === "niches" || s === "shelves" || s === "glass") ? null : "light";
      if (l === "under") return (WORKS[w.work].unit && w.unit) || w.work === "vasque" || w.work === "cuisine" ? null : "light";
      // light between the slats needs slats; behind the wood or at its foot, a wall that is dressed
      if (l === "slats") return WORKS[w.work].wall && w.panel === "slats" ? null : "light";
      if (l === "edge" || l === "floor") return WORKS[w.work].wall ? null : "light";
      if (l === "tv") return w.work === "tv" ? null : "light";
      return null;
    }
    default: return null;
  }
}

const hidden = (off: WallOff, key: Key, v: string) => !!(GONE as Partial<Record<Key, readonly string[]>>)[key]?.includes(v) || (key in off && off[key as keyof WallOff].includes(v));
/** the choices to show, without the ones the owner hides */
export const offered = <K extends Key>(key: K, off: WallOff = NO_WALL_OFF): Values[K][] => (ALL[key] as readonly Values[K][]).filter((v) => !hidden(off, key, v));
/** the storage this piece has room for; the rest is left out, not greyed */
export const fittings = (w: Wall, off: WallOff = NO_WALL_OFF) => offered("storage", off).filter((s) => WORKS[w.work].storage.includes(s));
/** the finishes of one material, in families; those the style refuses are left in, with their reason */
export const finishes = (w: Wall, off: WallOff = NO_WALL_OFF) => offered("wood", off).filter((id) => FAMILIES[w.material].includes(familyOf(id)));

const clamp = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(n / STEP) * STEP));

/**
 * The wall with a choice made, and every other choice brought back to something the atelier can make.
 * `moved`: what had to change, for the visitor to be told. A finish picked from outside the composer
 * (the pictures above it) wins over the material: the material follows.
 */
export function choose(before: Wall, patch: Partial<Wall>, off: WallOff = NO_WALL_OFF): { wall: Wall; moved: Key[] } {
  const w: Wall = { ...before, ...patch };
  const moved: Key[] = [];
  const one = <K extends "work" | "room" | "panel" | "material" | "wood" | "core" | "opening" | "mirror">(key: K) => {
    const ok = (v: Values[K]) => !hidden(off, key, v) && why(w, key, v) === null;
    const was = w[key] as unknown as Values[K];
    if (ok(was)) return;
    const list = ALL[key] as readonly Values[K][];
    // the nearest: for a finish one of the same family first, else the first that can be made
    const near = key === "wood" ? list.find((v) => ok(v) && familyOf(v as Wood) === familyOf(w.wood)) : undefined;
    const next = near ?? list.find(ok);
    if (next === undefined) return;
    Object.assign(w, { [key]: next });
    moved.push(key);
  };
  if (w.work !== before.work) {
    const info = WORKS[w.work];
    // a new piece opens at its own size, with its own storage. The finish stays, and so does a style the
    // visitor picked; a wet room and its panel core stay with the piece that needed them
    if (!("panel" in patch) && w.panel === WORKS[before.work].panel) w.panel = info.panel;
    if (!("room" in patch) && isWet(before)) { w.room = info.rooms[0]; if (!("core" in patch)) w.core = "standard"; }
    if (!("width" in patch)) w.width = info.width.start;
    if (!("height" in patch)) w.height = info.height.start;
    if (!("storage" in patch)) w.storage = info.start.filter((s) => !hidden(off, "storage", s));
    if (!("room" in patch) && !info.rooms.includes(w.room)) w.room = info.rooms[0];
    if (!("light" in patch)) w.light = START_LIGHTS;
    // a TV wall is drawn around a television, and as wide as it asks for
    if (!("tv" in patch)) { w.tv = w.work === "tv" ? TV_START : null; if (w.tv && !("width" in patch)) w.width = panelForTv(w.tv); }
    if (!("items" in patch)) w.items = null;
  }
  one("work");
  if (w.work !== "tv") w.tv = null;
  if (w.tv) {
    w.tv = Math.min(TV_RANGE[1], Math.max(TV_RANGE[0], Math.round(w.tv)));
    // the panel follows the television; widened by hand it stays wide, but never narrower than the screen asks
    if (w.tv !== before.tv && !("width" in patch)) w.width = panelForTv(w.tv);
    w.width = Math.max(w.width, tvMin(w.tv));
  }
  w.width = clamp(w.width, WORKS[w.work].width);
  // an entrance is never narrower than the mirror it holds
  if (w.work === "entree" && w.mirror !== "none") w.width = Math.max(w.width, Math.ceil(MIRROR_CM[w.mirror].w / 10) * 10 + 10);
  w.height = clamp(w.height, WORKS[w.work].height);
  one("room");
  one("panel");
  if ("wood" in patch && !FAMILIES[w.material].includes(familyOf(w.wood))) {
    const m = materials.find((x) => !hidden(off, "material", x) && FAMILIES[x].includes(familyOf(w.wood)) && why(w, "material", x) === null);
    if (m) w.material = m;
  }
  one("material");
  one("wood");
  one("core");
  one("opening");
  one("mirror");
  // the pieces placed by hand say what storage there is, and a storage ticked or cleared adds or takes its pieces
  // a niche ticked on a TV wall is made for its screen, like one that is added
  if (w.work === "tv" && before.work === "tv" && !w.items && "storage" in patch && w.storage.includes("niches") && !before.storage.includes("niches")) {
    const bare = { ...w, storage: w.storage.filter((s) => s !== "niches") };
    w.items = addItem(bare, itemsOf(bare), "niche");
  }
  const byHand = isFree(w) && w.items !== null;
  // only its size moved: the pieces follow from where they were last arranged, so none is lost to a size tried on the way
  const resized = byHand && before.items !== null && before.work === w.work && Object.keys(patch).every((k) => k === "width" || k === "height" || k === "tv");
  if (resized) {
    w.from = before.from ?? { width: before.width, height: before.height, tv: before.tv, items: before.items! };
    w.items = follow(w);
    const kinds = new Set(w.from.items.map((i) => i.kind));
    w.storage = [...new Set([...w.storage, ...(kinds.has("niche") ? ["niches" as const] : []), ...(kinds.has("drawer") ? ["drawers" as const] : [])])];
  } else delete w.from;
  if (!byHand) w.items = null;
  else if ("items" in patch) {
    const kinds = new Set(w.items!.map((i) => i.kind));
    if (kinds.has("drawer") && !w.unit && WORKS[w.work].unit) w.unit = true;
    w.storage = [...w.storage.filter((s) => s !== "niches" && s !== "drawers"), ...(kinds.has("niche") ? ["niches" as const] : []), ...(kinds.has("drawer") || (hasFronts(w) && w.storage.includes("drawers")) ? ["drawers" as const] : [])];
  }
  const kept = w.storage.filter((s) => s !== "soft" && !hidden(off, "storage", s) && why(w, "storage", s) === null);
  const next = storages.filter((s) => kept.includes(s) || (s === "soft" && w.storage.includes("soft") && !hidden(off, "storage", "soft") && opens({ ...w, storage: kept })));
  if (w.work === before.work && w.storage.some((s) => s !== "soft" && !next.includes(s))) moved.push("storage");
  w.storage = next;
  if (byHand) {
    w.items = w.items!.filter((i) => w.storage.includes(i.kind === "niche" ? "niches" : "drawers"));
    if ("light" in patch) w.items = w.items.map((i) => (i.kind === "niche" ? { ...i, led: w.light.includes("niches") } : i));
    const fitted = refit(w);
    w.items = fitted.items;
    if ((fitted.lost || (resized && w.items.length < w.from!.items.length)) && !moved.includes("storage")) moved.push("storage");
    // ticked, and nothing of that kind on the wall yet
    if ("storage" in patch) for (const [s, kind] of [["drawers", "drawer"], ["niches", "niche"]] as const)
      if (w.storage.includes(s) && !w.items.some((i) => i.kind === kind) && !(kind === "drawer" && hasFronts(w))) w.items = addItem(w, w.items, kind) ?? w.items;
    // a storage with nothing left on the wall is not storage
    w.storage = w.storage.filter((s) => (s !== "niches" || w.items!.some((i) => i.kind === "niche")) && (s !== "drawers" || hasFronts(w) || w.items!.some((i) => i.kind === "drawer")));
    w.storage = w.storage.filter((s) => s !== "soft" || opens(w));
    if ("items" in patch) w.light = w.items.some((i) => i.led) ? [...new Set([...w.light, "niches" as const])] : w.light.filter((l) => l !== "niches" || w.storage.includes("shelves"));
  }
  w.light = lights.filter((l) => w.light.includes(l) && why(w, "light", l) === null);
  return { wall: w, moved };
}

/** where the composer opens: the usual entrance, moved off whatever the owner hides */
export const startWall = (off: WallOff = NO_WALL_OFF): Wall => {
  const work = offered("work", off)[0] ?? START.work;
  return choose(START, work === START.work ? {} : { work }, off).wall;
};

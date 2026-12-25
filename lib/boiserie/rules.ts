import type { Locale } from "@/lib/site";
import {
  FAMILIES, SLIDE_MIN, START, STEP, WORKS, type Core, type Light, type Material, type MirrorShape, type Opening, type Panel, type Room, type Storage, type Wall, type Wood, type Work,
  cores, familyOf, lights, materials, mirrorShapes, openings, panels, rooms, storages, wallWords, woods, works,
} from "./options";

/** the choices the owner switched off (lib/shop/options.ts), as ids per list; none by default */
export type WallOff = { work: readonly string[]; panel: readonly string[]; material: readonly string[]; wood: readonly string[]; storage: readonly string[]; opening: readonly string[] };
export const NO_WALL_OFF: WallOff = { work: [], panel: [], material: [], wood: [], storage: [], opening: [] };

type Values = { work: Work; room: Room; panel: Panel; material: Material; wood: Wood; core: Core; storage: Storage; opening: Opening; light: Light; mirror: MirrorShape };
export type Key = keyof Values;
const ALL: { [K in Key]: readonly Values[K][] } = { work: works, room: rooms, panel: panels, material: materials, wood: woods, core: cores, storage: storages, opening: openings, light: lights, mirror: mirrorShapes };

export const isWet = (w: Pick<Wall, "room" | "work">) => w.room === "bain" || w.room === "cuisine" || w.work === "vasque" || w.work === "cuisine";
/** whether something in it opens */
export const opens = (w: Pick<Wall, "storage" | "work" | "unit">) => holds(w) && w.storage.some((s) => (["doors", "slides", "glass", "mirrored", "drawers"] as Storage[]).includes(s));
/** whether there is a piece of furniture to put storage in: a dressed wall may be left bare */
export const holds = (w: Pick<Wall, "work" | "unit">) => !WORKS[w.work].unit || w.unit;

/** why not, in the visitor's words */
const WHY = {
  textileWork: ["Le plaquage textile va sur un mur ou une tête de lit.", "Upholstery goes on a wall or a headboard."],
  textileWet: ["Pas de tissu dans une pièce d’eau.", "No fabric in a wet room."],
  screenWork: ["Un claustra laisse passer la lumière : il ne ferme pas un meuble.", "A cut screen lets light through: it cannot close a unit."],
  divider: ["Une séparation laisse passer le jour : tasseaux, claustra ou casiers lisses.", "A divider lets daylight through: slats, cut screen or plain boxes."],
  wallOnly: ["Ce style habille un mur, pas un meuble.", "This style dresses a wall, not a unit."],
  fabric: ["Le tissu va avec le plaquage textile.", "Fabric goes with the upholstered style."],
  onlyFabric: ["Le plaquage textile se fait en tissu.", "The upholstered style is made in fabric."],
  solidWet: ["Le bois massif travaille avec l’humidité.", "Solid wood moves with humidity."],
  marble: ["Un décor marbre se pose sur un panneau lisse.", "A marble decor needs a smooth panel."],
  hydro: ["Pièce d’eau : MDF hydrofuge.", "Wet room: moisture-resistant MDF."],
  slides: ["Portes coulissantes : à partir de 140 cm de large.", "Sliding doors: from 140 cm wide."],
  place: ["Cet ouvrage n’en a pas la place.", "This piece has no room for it."],
  unit: ["Ajoutez d’abord le meuble.", "Add the unit first."],
  soft: ["La fermeture amortie va avec des portes ou des tiroirs.", "Soft close goes with doors or drawers."],
  room: ["Cette pièce ne convient pas à cet ouvrage.", "This room does not suit this piece."],
  light: ["Rien à éclairer à cet endroit.", "Nothing to light there."],
} as const;
type Why = keyof typeof WHY;
export const whyWords = (why: Why, lang: Locale) => WHY[why][lang === "fr" ? 0 : 1];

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
      return null;
    }
    default: return null;
  }
}

const hidden = (off: WallOff, key: Key, v: string) => key in off && (off[key as keyof WallOff]).includes(v);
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
    if (!("light" in patch)) w.light = lights;
  }
  one("work");
  w.width = clamp(w.width, WORKS[w.work].width);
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
  const kept = w.storage.filter((s) => s !== "soft" && !hidden(off, "storage", s) && why(w, "storage", s) === null);
  const next = storages.filter((s) => kept.includes(s) || (s === "soft" && w.storage.includes("soft") && !hidden(off, "storage", "soft") && opens({ ...w, storage: kept })));
  if (w.work === before.work && w.storage.some((s) => s !== "soft" && !next.includes(s))) moved.push("storage");
  w.storage = next;
  w.light = lights.filter((l) => w.light.includes(l) && why(w, "light", l) === null);
  return { wall: w, moved };
}

/** where the composer opens: the usual entrance, moved off whatever the owner hides */
export const startWall = (off: WallOff = NO_WALL_OFF): Wall => {
  const work = offered("work", off)[0] ?? START.work;
  return choose(START, work === START.work ? {} : { work }, off).wall;
};

/** "Finition : Chêne naturel", one line per change, for the visitor */
export function movedWords(w: Wall, moved: Key[], lang: Locale): string {
  const t = wallWords(lang), fr = lang === "fr";
  const said: Partial<Record<Key, string>> = {
    room: t.rooms[w.room], panel: t.panels[w.panel], material: t.materials[w.material], wood: t.woods[w.wood], core: t.cores[w.core], opening: t.openings[w.opening],
    storage: w.storage.length ? w.storage.map((s) => t.storage[s]).join(", ") : fr ? "aucun" : "none",
  };
  const list = moved.flatMap((k) => (said[k] ? [said[k]] : []));
  return list.length ? `${fr ? "Ajusté : " : "Adjusted: "}${list.join(" · ")}` : "";
}

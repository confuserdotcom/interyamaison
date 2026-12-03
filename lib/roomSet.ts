/**
 * Which furniture set a room downloads, if any. The sets are built and light-baked in Blender
 * (scripts/rooms/) and packed in two sizes: `<room>.glb` and `<room>-lite.glb`. Until a set has
 * landed, and for a room without one, the room drawn in code stands in, so nothing waits on it.
 * Pure, so it is tested; components/studio/materials.ts fetches what it names.
 */
import type { Quality } from "./quality";
import { DEFAULT_STYLE, type RoomId, type StyleId, styleIds } from "./rooms";

/** rooms whose set is built (public/rooms/); the rest are still drawn in code */
export const ROOM_SETS: readonly RoomId[] = ["living", "hall", "bedroom", "bath", "office", "salon", "shop"];

/**
 * Rooms built in each other style, one file per style per room (`<room>-<style>.glb`). A room
 * not built in a style yet shows its moderne set.
 */
export const STYLE_SETS: Readonly<Record<StyleId, readonly RoomId[]>> = { moderne: ROOM_SETS, riad: ["living", "bedroom", "hall", "bath", "office", "salon"], japandi: ["living", "bedroom", "hall", "bath", "office", "salon"], minimal: ["living", "bedroom", "hall", "bath", "office", "salon"] };

/** the style a room is drawn in: the one asked for once it is built there, else moderne */
export const setStyle = (room: RoomId, style: StyleId): StyleId =>
  STYLE_SETS[style].includes(room) ? style : DEFAULT_STYLE;

/** the styles a buyer can pick: moderne, and each style built in at least one room */
export const pickableStyles = (): StyleId[] => styleIds.filter((s) => s === DEFAULT_STYLE || STYLE_SETS[s].length > 0);

const stem = (room: RoomId, style: StyleId) => {
  const s = setStyle(room, style);
  return s === DEFAULT_STYLE ? room : `${room}-${s}`;
};

export const ROOM_BASE = "/rooms/";

export type Network = { saveData?: boolean; effectiveType?: string };

/** a connection where several megabytes would hurt: data saver on, or 2G / 3G */
export const slowNetwork = (n: Network | undefined) =>
  !!n && (n.saveData === true || /^(slow-2g|2g|3g)$/.test(n.effectiveType ?? ""));

/**
 * The set's address for a room at a quality step, or null to stay on the code room: no set
 * built yet, or a slow connection (where the lite set is offered only when asked for).
 */
export function roomSetUrl(room: RoomId, q: Pick<Quality, "setLod">, net?: Network, asked = false, style: StyleId = DEFAULT_STYLE): string | null {
  if (!ROOM_SETS.includes(room)) return null;
  const slow = slowNetwork(net);
  if (slow && !asked) return null;
  const lite = q.setLod === "lite" || slow;
  return `${ROOM_BASE}${stem(room, style)}${lite ? "-lite" : ""}.glb`;
}

/** the room's light probe (an equirectangular HDR baked from the mirror's place), or null */
export const roomProbeUrl = (room: RoomId, style: StyleId = DEFAULT_STYLE) =>
  ROOM_SETS.includes(room) ? `${ROOM_BASE}${stem(room, style)}-probe.hdr` : null;

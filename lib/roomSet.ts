/**
 * Which furniture set a room downloads, if any. The sets are built and light-baked in Blender
 * (scripts/rooms/) and packed in two sizes: `<room>.glb` and `<room>-lite.glb`. Until a set has
 * landed, and for a room without one, the room drawn in code stands in, so nothing waits on it.
 * Pure, so it is tested; components/studio/materials.ts fetches what it names.
 */
import type { Quality } from "./quality";
import type { RoomId } from "./rooms";

/** rooms whose set is built (public/rooms/); the rest are still drawn in code */
export const ROOM_SETS: readonly RoomId[] = ["living", "hall", "bedroom", "bath", "office", "salon", "shop"];

export const ROOM_BASE = "/rooms/";

export type Network = { saveData?: boolean; effectiveType?: string };

/** a connection where several megabytes would hurt: data saver on, or 2G / 3G */
export const slowNetwork = (n: Network | undefined) =>
  !!n && (n.saveData === true || /^(slow-2g|2g|3g)$/.test(n.effectiveType ?? ""));

/**
 * The set's address for a room at a quality step, or null to stay on the code room: no set
 * built yet, or a slow connection (where the lite set is offered only when asked for).
 */
export function roomSetUrl(room: RoomId, q: Pick<Quality, "setLod">, net?: Network, asked = false): string | null {
  if (!ROOM_SETS.includes(room)) return null;
  const slow = slowNetwork(net);
  if (slow && !asked) return null;
  const lite = q.setLod === "lite" || slow;
  return `${ROOM_BASE}${room}${lite ? "-lite" : ""}.glb`;
}

/** the room's light probe (an equirectangular HDR baked from the mirror's place), or null */
export const roomProbeUrl = (room: RoomId) => (ROOM_SETS.includes(room) ? `${ROOM_BASE}${room}-probe.hdr` : null);

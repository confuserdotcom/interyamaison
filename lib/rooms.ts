// The places a mirror can go. Only facts live here (no rendering), so the
// rules that depend on the room can be tested.

export const roomIds = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"] as const;
export type RoomId = (typeof roomIds)[number];

export const wallIds = ["cream", "linen", "sage", "clay", "mist", "charcoal"] as const;
export type WallId = (typeof wallIds)[number];

export const WALLS: Record<WallId, string> = {
  cream: "#efe9df", linen: "#e2d6c2", sage: "#c9d3bf", clay: "#d9a98f", mist: "#c3ced6", charcoal: "#4a4643",
};

/** A wall colour: one of the named paints, or any colour as "#rrggbb". */
export type WallColour = WallId | `#${string}`;

const HEX = /^#?([0-9a-f]{6})$/i;

/** Reads a wall colour from a link: a paint name, or six hex digits with or without "#". */
export function parseWall(value: string | null): WallColour | null {
  if (!value) return null;
  if ((wallIds as readonly string[]).includes(value)) return value as WallId;
  const m = HEX.exec(value.trim());
  return m ? (`#${m[1].toLowerCase()}` as WallColour) : null;
}

/** The colour to paint, as "#rrggbb". */
export const wallHex = (c: WallColour): string => (c.startsWith("#") ? c : WALLS[c as WallId]);

/** How a wall colour goes into a link: the paint name, or the six digits without "#". */
export const wallParam = (c: WallColour): string => (c.startsWith("#") ? c.slice(1) : c);

/** Every room is the same box, in centimetres. */
export const ROOM_SIZE = { width: 600, height: 300, depth: 540 } as const;

export type RoomDef = {
  wall: WallId;
  /** top of whatever stands under the mirror, in cm: a hung mirror starts above it */
  surface: number;
  /** where a hung mirror's bottom edge starts, in cm from the floor */
  y: number;
  mount: "wall" | "floor";
  /** width, in cm, of the furniture standing against the wall at its middle (none in a salon or a shop) */
  under?: number;
};

export const ROOMS: Record<RoomId, RoomDef> = {
  living: { wall: "cream", surface: 84, y: 100, mount: "wall", under: 130 },
  hall: { wall: "linen", surface: 84, y: 100, mount: "wall", under: 110 },
  bath: { wall: "mist", surface: 108, y: 115, mount: "wall", under: 130 },
  bedroom: { wall: "linen", surface: 84, y: 98, mount: "wall", under: 130 },
  office: { wall: "sage", surface: 74, y: 92, mount: "wall", under: 170 },
  salon: { wall: "cream", surface: 84, y: 96, mount: "wall" },
  shop: { wall: "cream", surface: 0, y: 40, mount: "floor" },
};

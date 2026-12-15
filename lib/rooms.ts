// The places a mirror can go. Only facts live here (no rendering), so the
// rules that depend on the room can be tested.

export const roomIds = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"] as const;
export type RoomId = (typeof roomIds)[number];

export const wallIds = ["cream", "linen", "sage", "clay", "mist", "charcoal"] as const;
export type WallId = (typeof wallIds)[number];

export const WALLS: Record<WallId, string> = {
  cream: "#efe9df", linen: "#e2d6c2", sage: "#c9d3bf", clay: "#d9a98f", mist: "#c3ced6", charcoal: "#4a4643",
};

/** The floors to choose from: real scans (public/materials), zellige drawn in code. */
export const floorIds = ["herringbone", "oak", "terrazzo", "travertine", "zellige", "concrete"] as const;
export type FloorId = (typeof floorIds)[number];

/** how furnished the room is: empty, styled (its set), or lived-in (the set plus everyday things) */
export const decorIds = ["bare", "styled", "lived"] as const;
export type DecorId = (typeof decorIds)[number];

/** the room's style: each is its own furniture set per room (lib/roomSet.ts); moderne is today's sets */
export const styleIds = ["moderne", "riad", "japandi", "minimal"] as const;
export type StyleId = (typeof styleIds)[number];
export const DEFAULT_STYLE: StyleId = "moderne";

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

/** Every room is the same box, in centimetres, unless the buyer types their own wall. */
export const ROOM_SIZE = { width: 600, height: 300, depth: 540 } as const;

/** The buyer's wall, in cm: width 150 to 800, height 200 to 400 (spec D). */
export type WallSize = { ww: number; wh: number };
export const WALL_LIMITS = { width: [150, 800], height: [200, 400], step: 5 } as const;
export const DEFAULT_WALL_SIZE: WallSize = { ww: ROOM_SIZE.width, wh: ROOM_SIZE.height };

const step = (n: number, [min, max]: readonly [number, number], fallback: number) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n / WALL_LIMITS.step) * WALL_LIMITS.step)) : fallback;

/** Any typed wall brought inside the limits, to the nearest 5 cm. */
export const clampWallSize = (s: Partial<WallSize>): WallSize => ({
  ww: step(s.ww ?? ROOM_SIZE.width, WALL_LIMITS.width, ROOM_SIZE.width),
  wh: step(s.wh ?? ROOM_SIZE.height, WALL_LIMITS.height, ROOM_SIZE.height),
});

export type RoomSize = { width: number; height: number; depth: number };

/** The room's box for a wall size, in cm: the wall's width and height, the usual depth. */
export const roomBox = (s?: Partial<WallSize>): RoomSize => ({ width: s?.ww ?? ROOM_SIZE.width, height: s?.wh ?? ROOM_SIZE.height, depth: ROOM_SIZE.depth });

export type RoomDef = {
  wall: WallId;
  floor: FloorId;
  /** top of whatever stands under the mirror, in cm: a hung mirror starts above it */
  surface: number;
  /** where a hung mirror's bottom edge starts, in cm from the floor */
  y: number;
  mount: "wall" | "floor";
  /** width, in cm, of the furniture standing against the wall at its middle (none in a shop) */
  under?: number;
  /**
   * the furniture is a counter running the wall's length, 10 cm short of each end (a salon's
   * styling stations): a standing mirror stands on it, never on the floor (CON-127)
   */
  counter?: true;
};

/** what the visitor calls a standing mirror in this room: on the counter in a salon, on the floor elsewhere */
export const mountKey = (mount: "wall" | "floor", room: RoomId): "wall" | "floor" | "counter" =>
  mount === "floor" && ROOMS[room].counter ? "counter" : mount;

export const ROOMS: Record<RoomId, RoomDef> = {
  living: { floor: "herringbone", wall: "cream", surface: 84, y: 100, mount: "wall", under: 130 },
  hall: { floor: "oak", wall: "linen", surface: 84, y: 100, mount: "wall", under: 110 },
  bath: { floor: "zellige", wall: "mist", surface: 108, y: 115, mount: "wall", under: 130 },
  bedroom: { floor: "oak", wall: "linen", surface: 84, y: 98, mount: "wall", under: 130 },
  office: { floor: "oak", wall: "sage", surface: 74, y: 92, mount: "wall", under: 170 },
  salon: { floor: "terrazzo", wall: "cream", surface: 84, y: 96, mount: "wall", counter: true },
  shop: { floor: "concrete", wall: "cream", surface: 0, y: 40, mount: "floor" },
};

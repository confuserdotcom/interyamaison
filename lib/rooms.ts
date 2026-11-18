// The places a mirror can go. Only facts live here (no rendering), so the
// rules that depend on the room can be tested.

export const roomIds = ["living", "hall", "bath", "bedroom", "office", "salon", "shop"] as const;
export type RoomId = (typeof roomIds)[number];

export const wallIds = ["cream", "linen", "sage", "clay", "mist", "charcoal"] as const;
export type WallId = (typeof wallIds)[number];

export const WALLS: Record<WallId, string> = {
  cream: "#efe9df", linen: "#e2d6c2", sage: "#c9d3bf", clay: "#d9a98f", mist: "#c3ced6", charcoal: "#4a4643",
};

/** The room as it opens, in centimetres: the visitor can type in their own wall's width and height. */
export const ROOM_SIZE = { width: 600, height: 300, depth: 540 } as const;

export type RoomSize = { width: number; height: number; depth: number };

/** The room for a wall of the given size, in centimetres. The depth never changes. */
export const roomSize = (s: { wallW: number; wallH: number }): RoomSize => ({ width: s.wallW, height: s.wallH, depth: ROOM_SIZE.depth });

export type RoomDef = {
  wall: WallId;
  /** top of whatever stands under the mirror, in cm: a hung mirror starts above it */
  surface: number;
  /** where a hung mirror's bottom edge starts, in cm from the floor */
  y: number;
  mount: "wall" | "floor";
};

export const ROOMS: Record<RoomId, RoomDef> = {
  living: { wall: "cream", surface: 84, y: 100, mount: "wall" },
  hall: { wall: "linen", surface: 84, y: 100, mount: "wall" },
  bath: { wall: "mist", surface: 108, y: 115, mount: "wall" },
  bedroom: { wall: "linen", surface: 84, y: 98, mount: "wall" },
  office: { wall: "sage", surface: 74, y: 92, mount: "wall" },
  salon: { wall: "cream", surface: 84, y: 96, mount: "wall" },
  shop: { wall: "cream", surface: 0, y: 40, mount: "floor" },
};

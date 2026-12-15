/**
 * Where pieces sit on the wall: layouts for a set, snapping, alignment and spreading.
 * Pure functions over plain boxes in cm (eng review, shape 1). The studio owns the state;
 * this module only answers "where should it go".
 *
 * A box: `x` is its centre, in cm from the middle of the wall (left is negative);
 * `y` is its bottom edge, in cm from the floor; `w` and `h` its size.
 */
import { ROOMS, ROOM_SIZE, type RoomId, type WallSize } from "./rooms";
import { type PieceSpec, neonHeight } from "./shop/pieces";

export type Box = { x: number; y: number; w: number; h: number };
/** what stands against the wall (a console, a sink, a bed): its centre, width and top */
export type Furniture = { x: number; w: number; top: number };
export type Wall = { width: number; height: number; margin: number };

export const WALL: Wall = { width: ROOM_SIZE.width, height: ROOM_SIZE.height, margin: 10 };
/** the wall the buyer typed in (the usual one when none was) */
export const wallOf = (s?: Partial<WallSize>): Wall => ({ ...WALL, width: s?.ww ?? WALL.width, height: s?.wh ?? WALL.height });
/** the centre of a piece hung at eye level, in cm from the floor */
export const EYE_LEVEL = 150;
/** how close, in cm, a piece has to come to a line before it snaps onto it */
export const SNAP = 3;

/** cm between two pieces of a set, unless the buyer picks another gap */
export const ROW_GAP = 40;

export const arrangements = ["row", "column", "grid", "gallery"] as const;
export type Arrangement = (typeof arrangements)[number];

/**
 * Offsets of each piece of a set from the set's anchor (centre x, bottom y), in cm.
 * "row" is exactly what `centres()` gives today (eng D4): same pitch, same order, no y shift.
 */
export function layout(arr: Arrangement, qty: number, w: number, h: number, gap = ROW_GAP): { dx: number; dy: number }[] {
  const n = Math.max(1, Math.floor(qty));
  const across = (count: number, size: number) => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * (size + gap));
  switch (arr) {
    case "row":
      return across(n, w).map((dx) => ({ dx, dy: 0 }));
    case "column":
      // stacked upwards from the anchor, the first piece at the bottom
      return Array.from({ length: n }, (_, i) => ({ dx: 0, dy: i * (h + gap) }));
    case "grid": {
      const cols = Math.ceil(Math.sqrt(n));
      const rows = Math.ceil(n / cols);
      return Array.from({ length: n }, (_, i) => {
        const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
        return { dx: across(inRow, w)[i % cols], dy: (rows - 1 - r) * (h + gap) };
      });
    }
    case "gallery":
      // a row whose pieces step up and down by a third of their height, the middle one highest
      return across(n, w).map((dx, i) => ({ dx, dy: n < 3 ? 0 : (i % 2 === (n % 2 ? 1 : 0) ? 1 : 0) * Math.round(h / 3) }));
  }
}

/** the box that holds a whole set */
export function setBox(anchor: { x: number; y: number }, arr: Arrangement, qty: number, w: number, h: number, gap = ROW_GAP): Box {
  const at = layout(arr, qty, w, h, gap);
  const left = Math.min(...at.map((p) => p.dx)) - w / 2, right = Math.max(...at.map((p) => p.dx)) + w / 2;
  const top = Math.max(...at.map((p) => p.dy)) + h;
  return { x: anchor.x + (left + right) / 2, y: anchor.y, w: right - left, h: top };
}

/** keeps a box on the wall, inside its margins; a box wider or taller than the wall is centred */
export function clampToWall(b: Box, wall: Wall = WALL): Box {
  const half = wall.width / 2 - wall.margin - b.w / 2;
  const x = half < 0 ? 0 : Math.min(half, Math.max(-half, b.x));
  const maxY = wall.height - wall.margin - b.h;
  const y = maxY < 0 ? Math.max(0, (wall.height - b.h) / 2) : Math.min(maxY, Math.max(0, b.y));
  return { ...b, x, y };
}

/** a line a piece can snap to: vertical lines (`axis: "x"`) at an x, horizontal ones at a y */
export type Guide = { axis: "x" | "y"; at: number; label: string };

/** every line on this wall a piece can snap to, other pieces' edges and centres included */
export function guides(furniture: Furniture | null, others: Box[] = [], wall: Wall = WALL): Guide[] {
  const g: Guide[] = [
    { axis: "x", at: 0, label: "wall-centre" },
    { axis: "y", at: wall.height / 2, label: "wall-middle" },
    { axis: "y", at: EYE_LEVEL, label: "eye-level" },
  ];
  if (furniture) {
    g.push(
      { axis: "x", at: furniture.x, label: "furniture-centre" },
      { axis: "x", at: furniture.x - furniture.w / 2, label: "furniture-left" },
      { axis: "x", at: furniture.x + furniture.w / 2, label: "furniture-right" },
      { axis: "y", at: furniture.top, label: "furniture-top" },
    );
  }
  for (const [i, o] of others.entries()) {
    g.push(
      { axis: "x", at: o.x, label: `piece-${i}-centre` },
      { axis: "x", at: o.x - o.w / 2, label: `piece-${i}-left` },
      { axis: "x", at: o.x + o.w / 2, label: `piece-${i}-right` },
      { axis: "y", at: o.y, label: `piece-${i}-bottom` },
      { axis: "y", at: o.y + o.h / 2, label: `piece-${i}-middle` },
      { axis: "y", at: o.y + o.h, label: `piece-${i}-top` },
    );
  }
  return g;
}

/**
 * Snaps a box to the nearest guide within `within` cm, on each axis on its own: its centre,
 * or either edge, whichever is closest. Returns the box and the guides it snapped to (to draw).
 */
export function snap(b: Box, lines: Guide[], within = SNAP): { box: Box; hit: Guide[] } {
  const best = (axis: "x" | "y", points: number[]) => {
    let pick: { shift: number; g: Guide } | null = null;
    for (const g of lines) {
      if (g.axis !== axis) continue;
      for (const p of points) {
        const shift = g.at - p;
        if (Math.abs(shift) <= within && (!pick || Math.abs(shift) < Math.abs(pick.shift))) pick = { shift, g };
      }
    }
    return pick;
  };
  const sx = best("x", [b.x, b.x - b.w / 2, b.x + b.w / 2]);
  const sy = best("y", [b.y + b.h / 2, b.y, b.y + b.h]);
  return {
    box: { ...b, x: b.x + (sx?.shift ?? 0), y: b.y + (sy?.shift ?? 0) },
    hit: [sx?.g, sy?.g].filter((g): g is Guide => !!g),
  };
}

/** the usual space between a piece and the furniture under it, in cm */
export const HAND = 20;

export const alignModes = ["left", "centre", "right", "top", "middle", "bottom", "furniture", "eye"] as const;
export type AlignMode = (typeof alignModes)[number];

/**
 * Moves a box to a spot on the wall. Left, right, top and bottom go to the wall's margins;
 * "furniture" centres it over the furniture, a hand above its top; "eye" puts its centre at
 * eye level. The result always stays on the wall.
 */
export function align(b: Box, mode: AlignMode, furniture: Furniture | null = null, wall: Wall = WALL): Box {
  const edge = wall.width / 2 - wall.margin - b.w / 2;
  const next = { ...b };
  switch (mode) {
    case "left": next.x = -edge; break;
    case "centre": next.x = 0; break;
    case "right": next.x = edge; break;
    case "top": next.y = wall.height - wall.margin - b.h; break;
    case "middle": next.y = (wall.height - b.h) / 2; break;
    case "bottom": next.y = furniture ? furniture.top + HAND : wall.margin; break;
    case "furniture":
      if (furniture) { next.x = furniture.x; next.y = furniture.top + HAND; }
      break;
    case "eye": next.y = EYE_LEVEL - b.h / 2; break;
  }
  return clampToWall(next, wall);
}

/** spreads boxes left to right with the same gap between each, around their current middle */
export function distribute(boxes: Box[], gap: number): Box[] {
  if (boxes.length < 2) return boxes.map((b) => ({ ...b }));
  const order = boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b.x - q.b.x);
  const total = order.reduce((t, { b }) => t + b.w, 0) + gap * (boxes.length - 1);
  const mid = (order[0].b.x - order[0].b.w / 2 + order.at(-1)!.b.x + order.at(-1)!.b.w / 2) / 2;
  let left = mid - total / 2;
  const out: Box[] = new Array(boxes.length);
  for (const { b, i } of order) {
    out[i] = { ...b, x: left + b.w / 2 };
    left += b.w + gap;
  }
  return out;
}

/** moves a box by a nudge (1 cm, 10 with Shift) and keeps it on the wall */
export const nudge = (b: Box, dx: number, dy: number, wall: Wall = WALL): Box => clampToWall({ ...b, x: b.x + dx, y: b.y + dy }, wall);

/** the distances the studio shows next to a piece: to the floor, the ceiling and the furniture top */
export function distances(b: Box, furniture: Furniture | null, wall: Wall = WALL) {
  return {
    floor: Math.round(b.y),
    ceiling: Math.round(wall.height - b.y - b.h),
    furniture: furniture && Math.abs(b.x - furniture.x) < (b.w + furniture.w) / 2 ? Math.round(b.y - furniture.top) : null,
  };
}

/** the furniture against the wall of a room, for snapping and "centre on the furniture" */
export function furnitureOf(room: RoomId, wall: Wall = WALL): Furniture | null {
  const r = ROOMS[room];
  // a counter runs the wall, as far as a mirror can slide (10 cm from each end)
  if (r.counter) return { x: 0, w: wall.width - 20, top: r.surface };
  // on a narrow wall the furniture is narrower too, leaving 15 cm at each end (as the 3D room draws it)
  return r.under ? { x: 0, w: Math.min(r.under, wall.width - 30), top: r.surface } : null;
}

/** a piece's size on the wall, in cm; wallpaper covers the wall and has no place of its own */
export function pieceSize(p: PieceSpec): { w: number; h: number } | null {
  switch (p.kind) {
    case "neon": return { w: p.width, h: neonHeight(p) };
    case "art": case "wood": return { w: p.width, h: p.height };
    case "wallpaper": return null;
  }
}

/** where a piece hangs before anyone moves it: the spots the studio has always used */
export function pieceHome(p: PieceSpec): { x: number; y: number } | null {
  const size = pieceSize(p);
  if (!size) return null;
  const { h } = size;
  switch (p.kind) {
    case "neon": return { x: 0, y: 160 - h / 2 };
    case "art": return { x: 0, y: Math.max(150, h / 2 + 90) - h / 2 };
    case "wood": return { x: 0, y: h >= 200 ? 0 : 145 - h / 2 };
    default: return null;
  }
}

/** a piece's place, kept on the wall for its size, rounded to the centimetre */
export function placePiece(p: PieceSpec, at: { x: number; y: number }, wall: Wall = WALL): { x: number; y: number } | null {
  const size = pieceSize(p);
  if (!size) return null;
  // a wall piece as tall as the room may stand on the floor and reach the ceiling: no margins
  const room = size.h + wall.margin > wall.height ? { ...wall, margin: 0 } : wall;
  const b = clampToWall({ x: at.x, y: at.y, ...size }, room);
  return { x: Math.round(b.x), y: Math.round(b.y) };
}

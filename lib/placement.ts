/**
 * Where pieces sit on the wall: layouts for a set, snapping, alignment and spreading.
 * Pure functions over plain boxes in cm (eng review, shape 1). The studio owns the state;
 * this module only answers "where should it go".
 *
 * A box: `x` is its centre, in cm from the middle of the wall (left is negative);
 * `y` is its bottom edge, in cm from the floor; `w` and `h` its size.
 */
import { footOf } from "./boiserie/made";
import type { Work } from "./boiserie/options";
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
    case "wood": return { x: 0, y: p.made ? footOf({ work: p.made.split(".")[0] as Work, height: h }) : h >= 200 ? 0 : 145 - h / 2 };
    default: return null;
  }
}

/** a piece's place, kept on the wall for its size, rounded to the centimetre */
export function placePiece(p: PieceSpec, at: { x: number; y: number }, wall: Wall = WALL): { x: number; y: number } | null {
  const size = pieceSize(p);
  if (!size) return null;
  const b = clampToWall({ x: at.x, y: at.y, ...size }, wallFor(size.h, wall));
  return { x: Math.round(b.x), y: Math.round(b.y) };
}

/** a wall piece as tall as the room may stand on the floor and reach the ceiling: no margins */
const wallFor = (h: number, wall: Wall): Wall => (h + wall.margin > wall.height ? { ...wall, margin: 0 } : wall);

// ── several pieces on one wall (CON-32, ADR 0024) ─────────────
// The studio keeps one piece in hand and the others where they were left. These rules keep
// them apart: a piece moved, resized or added never covers another one.

/**
 * The most pieces one wall holds: each adds draw calls to the 3D view (scripts/e2e/budget.mjs).
 * The mirrors count as one, as a set always did, whether they hang as a set or one by one (CON-301).
 */
export const MAX_PIECES = 4;
/** the most mirrors one wall holds, sets and single ones together: each draws the room again in its glass */
export const MAX_MIRRORS = 4;

/**
 * Whether two kinds of piece may cover the same part of the wall: only a wood wall and what the
 * atelier mounts on it, a neon (CON-300) or a mirror (CON-305). Every other pair is kept apart.
 */
export const mayStack = (a: string, b: string) => (a === "wood" && ON_WOOD.has(b)) || (b === "wood" && ON_WOOD.has(a));
const ON_WOOD = new Set(["neon", "mirror"]);

/** how far the front of a wood wall stands from the wall, in m, as the 3D view draws it (PieceModel.tsx) */
export const WOOD_FACE: Record<Extract<PieceSpec, { kind: "wood" }>["style"], number> = { slats: 0.034, panel: 0.02, screen: 0.045 };

/** the slats of a wood wall, in m: how wide one is, and the dark gap after it */
export const SLAT = 0.027, SLAT_GAP = 0.013;

/** a wood wall on the wall: its place in cm, its tilt in degrees, its style and its wood */
export type WoodOnWall = Pick<Extract<PieceSpec, { kind: "wood" }>, "style" | "wood"> & { box: Box; rot: number; /** its true colour, when it is not one of the four plain woods */ hex?: string };

/** the wood wall a piece hangs on: the one under any part of it (the one standing out most), null on the bare wall */
export const woodUnder = <T extends Pick<WoodOnWall, "box" | "style">>(piece: Box, woods: T[]): T | null =>
  woods.filter((w) => overlaps(piece, w.box)).reduce<T | null>((best, w) => (best && WOOD_FACE[best.style] >= WOOD_FACE[w.style] ? best : w), null);

/** whether two boxes cover the same part of the wall; edges that only touch do not count */
export function overlaps(a: Box, b: Box): boolean {
  const e = 1e-6;
  return a.x - a.w / 2 < b.x + b.w / 2 - e && b.x - b.w / 2 < a.x + a.w / 2 - e && a.y < b.y + b.h - e && b.y < a.y + a.h - e;
}

/** the least space kept between two pieces, in cm: frames and neon plates never touch */
export const PIECE_GAP = 5;
/** the space a new piece is given beside the others, in cm: they read as a hung group */
export const ADD_GAP = 20;

/**
 * The box moved the least it can so that it stays `gap` cm clear of all the others and on the
 * wall: beside, above or below one of them, in whole centimetres. A box already clear stays
 * where it is. `floor`: it stands on the floor, so it only slides sideways. Null when there is
 * no such place.
 */
export function avoid(b: Box, others: Box[], wall: Wall = WALL, floor = false, gap = PIECE_GAP): Box | null {
  // each other piece grown by the gap on every side: clear of that is gap cm away from the piece
  const grown = others.map((o) => ({ x: o.x, y: o.y - gap, w: o.w + 2 * gap, h: o.h + 2 * gap }));
  const free = (c: Box) => grown.every((o) => !overlaps(c, o));
  if (free(b)) return b;
  // every edge of every other piece, rounded away from it, so a half centimetre never overlaps;
  // right before left and above before below, so a tie goes where a new piece reads next
  const xs = [b.x], ys = [b.y];
  for (const o of grown) {
    xs.push(Math.ceil(o.x + o.w / 2 + b.w / 2), Math.floor(o.x - o.w / 2 - b.w / 2));
    if (!floor) ys.push(Math.ceil(o.y + o.h), Math.floor(o.y - b.h));
  }
  const room = wallFor(b.h, wall);
  let best: Box | null = null, far = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      const c = clampToWall({ ...b, x, y }, room);
      const r = { ...c, x: Math.round(c.x), y: floor ? b.y : Math.round(c.y) };
      const d = Math.hypot(r.x - b.x, r.y - b.y);
      if (d < far && free(r)) { best = r; far = d; }
    }
  }
  return best;
}

/**
 * Where a piece added to a wall first hangs: its usual spot, or beside the others at that same
 * height (pieces on one wall read as a row), or else the nearest free spot. Null for wallpaper
 * or a wall with no room left.
 */
export function freeSpot(p: PieceSpec, others: Box[], wall: Wall = WALL): { x: number; y: number } | null {
  const size = pieceSize(p), home = pieceHome(p);
  if (!size || !home) return null;
  const at = { ...placePiece(p, home, wall)!, ...size };
  const b = avoid(at, others, wall, true, ADD_GAP) ?? avoid(at, others, wall, false, ADD_GAP) ?? avoid(at, others, wall);
  return b && { x: b.x, y: b.y };
}

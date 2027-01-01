// The real mirror: its outline in metres, where it can go, its surface, its
// weight, and how a configuration travels in a link. No rendering here, so
// all of it is tested.

import { DEFAULT_WALL_SIZE, ROOMS, type DecorId, type FloorId, type StyleId, type RoomId, type WallColour, type WallSize, clampWallSize, decorIds, floorIds, styleIds, parseWall, roomBox, roomIds, wallParam } from "./rooms";
import { type FrameId, type GlassId, type ShapeId, frameIds, glassIds, shapeIds } from "./site";
import { type CustomShape, aspectOf, customPoints, decodeShape, encodeShape, widthRange } from "./customOutline";
import { type Pt, arch, blob, capsule, cloud, drop, ellipse, halfMoon, rect, resample, sun, wavy } from "./sketch";
import { ROW_GAP, type Arrangement, arrangements, furnitureOf, layout, setBox, wallOf } from "./placement";
import { toCurrentLink } from "./linkVersion";

export { ROW_GAP };

export const mountIds = ["wall", "floor"] as const;
export type MountId = (typeof mountIds)[number];
export const studioFrameIds = [...frameIds, "none"] as const;
export type StudioFrameId = FrameId | "none";
export const thicknessIds = ["thin", "regular", "wide"] as const;
export type ThicknessId = (typeof thicknessIds)[number];
export const ledIds = ["none", "back", "front", "bulbs"] as const;
export type LedId = (typeof ledIds)[number];
export const toneIds = ["warm", "neutral", "cool"] as const;
export type ToneId = (typeof toneIds)[number];

/**
 * A frame with its own outline (CON-71, ADR 0010): the frame is a solid panel of this outline,
 * and the glass sits inside it. "follow" is the frame of old, hugging the glass.
 */
export const frameOutlineIds = ["rect", "square", "rounded", "round", "oval", "arch", "hex", "oct", "sun", "organic"] as const;
export type FrameOutlineId = (typeof frameOutlineIds)[number];
export const studioOutlineIds = ["follow", ...frameOutlineIds] as const;
export type StudioOutlineId = (typeof studioOutlineIds)[number];
/** outlines drawn from one radius or as a square: as tall as they are wide */
export const isSquareOutline = (fo: StudioOutlineId) => fo === "square" || fo === "round" || fo === "sun";
/** cm of panel between the glass and the panel's edge, and the narrowest glass a panel may leave */
export const PANEL = { margin: [5, 40], step: 5, default: 10, minGlass: 20 } as const;

/**
 * Frame extras (CON-84, ADR 0011). Between glass and frame: a solid panel, or nothing but the
 * wall, the glass held to the frame by spacers. The glass sits flush or raised on the panel.
 * The frame is one line or two. Which go together is the workshop's rule, kept in `extrasOf`.
 */
export const fillIds = ["panel", "open"] as const;
export type FillId = (typeof fillIds)[number];
/** cm of glass edge per spacer on an open frame, and the fewest a glass is held by: a workshop assumption */
export const SPACERS = { every: 30, least: 4 } as const;
/** m: how far raised glass stands proud of the panel, and the gap between the two lines of a double frame */
export const RAISE = 0.012;
export const DOUBLE_GAP = 0.012;

/** the catalogue's shapes, and the visitor's own design */
export const studioShapeIds = [...shapeIds, "custom"] as const;
export type StudioShapeId = ShapeId | "custom";

export type MirrorSpec = {
  room: RoomId;
  wall: WallColour;
  floor: FloorId;
  /** how furnished the room is; kept from room to room */
  decor: DecorId;
  /** the room's style (kept from room to room) */
  style: StyleId;
  shape: StudioShapeId;
  /** the visitor's own outline, kept when another shape is picked so it can be picked again */
  custom: CustomShape | null;
  /** centimetres */
  width: number;
  /** centimetres */
  height: number;
  frame: StudioFrameId;
  /**
   * The frame's own outline, or "follow" (the frame hugs the glass). When it is not "follow",
   * width and height above are the whole panel's, and the glass is fitted inside it (frameFit).
   */
  fo: StudioOutlineId;
  /** cm of panel kept around the glass, when the frame has its own outline */
  pm: number;
  /** with a frame of its own outline: a solid panel, or an open frame with spacers (CON-84) */
  fill: FillId;
  /** glass raised on the panel instead of flush with it; only on a solid panel */
  raised: boolean;
  /** a frame of two lines instead of one; any frame */
  double: boolean;
  thickness: ThicknessId;
  glass: GlassId;
  bevel: boolean;
  led: LedId;
  tone: ToneId;
  antifog: boolean;
  mount: MountId;
  /** centre of the mirror (or of the row), in cm from the middle of the wall */
  x: number;
  /** bottom edge, in cm from the floor */
  y: number;
  /** how many identical mirrors in a set */
  qty: number;
  /** how a set of two or more is laid out on the wall */
  arr: Arrangement;
  /** cm between two mirrors of a set */
  gap: number;
  /** the buyer's wall, in cm: width and height */
  ww: number;
  wh: number;
};

type SetOf = Pick<MirrorSpec, "width" | "height" | "qty"> & Partial<Pick<MirrorSpec, "arr" | "gap" | "mount">>;

export const LIMITS = { width: [30, 140], height: [30, 200], step: 5, qty: [1, 4], gap: [5, 80] } as const;
/** cm kept free at the ceiling and at each end of the wall */
const MARGIN = 10;

export const DEFAULT_SPEC: MirrorSpec = {
  room: "living", wall: "cream", floor: "herringbone", decor: "styled", style: "moderne", shape: "arch", custom: null, width: 80, height: 160, frame: "brass", fo: "follow", pm: PANEL.default, fill: "panel", raised: false, double: false, thickness: "regular",
  glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 100, qty: 1,
  arr: "row", gap: ROW_GAP, ...DEFAULT_WALL_SIZE,
};

/** Shapes drawn from a single radius: their height always follows their width. */
export const isRound = (shape: StudioShapeId) => shape === "round" || shape === "sun";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clampStep = (n: number, [min, max]: readonly [number, number]) =>
  clamp(Math.round(n / LIMITS.step) * LIMITS.step, min, max);

export const rowWidth = (spec: Pick<MirrorSpec, "width" | "qty"> & Partial<Pick<MirrorSpec, "gap">>) =>
  spec.qty * spec.width + (spec.qty - 1) * (spec.gap ?? ROW_GAP);

/** A floor mirror stands on the floor: a set of them can only stand side by side. */
const arrOf = (spec: SetOf): Arrangement => (spec.mount === "floor" ? "row" : spec.arr ?? "row");

/** Width and height of the whole set, in cm. */
export function setSize(spec: SetOf): { w: number; h: number } {
  const b = setBox({ x: 0, y: 0 }, arrOf(spec), spec.qty, spec.width, spec.height, spec.gap ?? ROW_GAP);
  return { w: b.w, h: b.h };
}

/** Where each mirror of a set sits: centre x and bottom y, in cm, the set's anchor being (spec.x, spec.y). */
export function spots(spec: SetOf & Pick<MirrorSpec, "x">): { x: number; dy: number }[] {
  return layout(arrOf(spec), spec.qty, spec.width, spec.height, spec.gap ?? ROW_GAP).map((p) => ({ x: spec.x + p.dx, dy: p.dy }));
}

/**
 * A set taken apart: each mirror alone, where it hung in the set, the first one first (CON-301).
 * Null for a single mirror, and for a set whose mirrors cannot each keep their place: the lowest
 * one of a tall column, or one of a long row on the floor, may be where the furniture stands, and
 * a mirror alone never goes there.
 */
export function splitSet(spec: MirrorSpec): MirrorSpec[] | null {
  if (spec.qty < 2) return null;
  const y = spec.mount === "wall" ? spec.y : 0;
  const at = spots(spec).map((p) => ({ x: Math.round(p.x), y: y + p.dy }));
  const each = at.map((p) => normalize({ ...spec, qty: 1, arr: "row", gap: ROW_GAP, ...p }));
  // the same place, and the same support: alone on the floor, one could step up onto the furniture
  const support = (s: MirrorSpec) => floorStand(s).at === "on";
  return each.every((m, i) => m.x === at[i].x && m.y === at[i].y && support(m) === support(spec)) ? each : null;
}

/** How far the bottom edge of a hung mirror (or set) can go, in cm from the floor. */
export function heightRange(spec: Pick<MirrorSpec, "room" | "height"> & Partial<SetOf> & Partial<WallSize>): [number, number] {
  const tall = spec.qty && spec.width ? setSize(spec as SetOf).h : spec.height;
  const top = roomBox(spec).height - MARGIN - tall;
  const low = ROOMS[spec.room].surface + 5;
  // a mirror too tall for the space above the furniture comes down in front of it
  return [Math.max(5, Math.min(low, top)), Math.max(5, top)];
}

/** How far the centre can slide left or right, in cm. */
export const slideRange = (spec: Pick<MirrorSpec, "width" | "qty"> & Partial<SetOf> & Partial<WallSize>) =>
  Math.max(0, Math.floor(roomBox(spec).width / 2 - MARGIN - setSize({ height: LIMITS.height[0], ...spec }).w / 2));

/** Brings any spec back inside what fits the workshop and the wall. */
/** The widest and tallest one mirror can be on this wall, in cm: never wider than the wall between its margins, nor taller than the wall allows. */
export function sizeLimits(spec: Partial<WallSize>) {
  const wall = clampWallSize(spec);
  return {
    width: [LIMITS.width[0], Math.min(LIMITS.width[1], Math.floor((wall.ww - 2 * MARGIN) / LIMITS.step) * LIMITS.step)] as const,
    // room above it for the ceiling margin, and 5 cm off the floor
    height: [LIMITS.height[0], Math.min(LIMITS.height[1], Math.floor((wall.wh - MARGIN - 5) / LIMITS.step) * LIMITS.step)] as const,
  };
}

export function normalize(input: MirrorSpec): MirrorSpec {
  // a frameless mirror has no panel: its size becomes the glass's
  const spec = input.frame === "none" && input.fo !== "follow" ? withOutline(input, "follow") : input;
  const wall = clampWallSize(spec);
  const most = sizeLimits(wall);
  // a mirror standing on a salon's counter is no taller than the room above the counter
  const fit = spec.mount === "floor" && ROOMS[spec.room].counter
    ? { ...most, height: [most.height[0], Math.max(most.height[0], Math.min(most.height[1], Math.floor((wall.wh - MARGIN - ROOMS[spec.room].surface) / LIMITS.step) * LIMITS.step))] as const }
    : most;
  const custom = spec.custom ?? null;
  // a custom shape without its outline (a broken link) falls back to the usual shape
  const shape = spec.shape === "custom" && !custom ? DEFAULT_SPEC.shape : spec.shape;
  const fo: StudioOutlineId = spec.frame === "none" ? "follow" : pick(spec.fo, studioOutlineIds, "follow");
  let width: number, height: number, pm: number = PANEL.default;
  if (fo !== "follow") {
    // width and height are the panel's; the glass is fitted inside, whatever its shape
    width = clampStep(spec.width, fit.width);
    height = clampStep(spec.height, fit.height);
    if (isSquareOutline(fo)) height = width = Math.min(width, fit.height[1]);
    if (fo === "arch") height = Math.max(height, clampStep(width / 2 + LIMITS.step, fit.height));
    // the panel never leaves less than PANEL.minGlass cm of glass
    const most = Math.floor((Math.min(width, height) - PANEL.minGlass) / 2 / PANEL.step) * PANEL.step;
    pm = clampStep(Number.isFinite(spec.pm) ? spec.pm : PANEL.default, [PANEL.margin[0], Math.max(PANEL.margin[0], Math.min(PANEL.margin[1], most))]);
  } else if (shape === "custom" && custom) {
    // the visitor's own design keeps its proportions: its height follows its width
    const [lo, hi] = widthRange(custom, fit);
    width = clamp(Math.round(spec.width), Math.min(lo, hi), hi);
    height = clamp(Math.round(width * aspectOf(custom)), fit.height[0], fit.height[1]);
  } else {
    width = clampStep(spec.width, fit.width);
    height = clampStep(spec.height, fit.height);
    // a round mirror is as tall as it is wide: on a low wall its width gives way
    if (isRound(shape)) height = width = Math.min(width, fit.height[1]);
    // an arch is a half circle on top of a rectangle: it cannot be flatter than that half circle
    if (shape === "arch") height = Math.max(height, clampStep(width / 2 + LIMITS.step, fit.height));
  }

  const arr: Arrangement = spec.mount === "floor" ? "row" : pick(spec.arr, arrangements, "row");
  const gap = clampStep(Number.isFinite(spec.gap) ? spec.gap : ROW_GAP, LIMITS.gap);
  let qty = clamp(Math.round(spec.qty), LIMITS.qty[0], LIMITS.qty[1]);
  const fits = (n: number) => {
    const size = setSize({ width, height, qty: n, arr, gap, mount: spec.mount });
    return size.w <= wall.ww - 2 * MARGIN && size.h <= wall.wh - MARGIN - 5;
  };
  while (qty > 1 && !fits(qty)) qty--;

  const set = { width, height, qty, arr, gap, mount: spec.mount, ...wall };
  const [low, high] = heightRange({ room: spec.room, ...set });
  const y = spec.mount === "floor" ? 0 : clamp(Math.round(spec.y), low, high);
  const reach = slideRange(set);
  let x = clamp(Math.round(spec.x), -reach, reach);
  // a floor mirror that cannot stand on the furniture goes beside it, on the side it is nearest
  if (spec.mount === "floor" && floorStand({ ...set, room: spec.room, y, x }).at === "beside") {
    const f = furnitureOf(spec.room, wallOf(wall))!;
    const half = setSize(set).w / 2 + 3;
    const sides = [f.x + f.w / 2 + half, f.x - f.w / 2 - half].filter((v) => Math.abs(v) <= reach);
    if (sides.length) x = Math.round(sides.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)));
  }
  return { ...spec, shape, custom, fo, pm, ...extrasOf({ ...spec, fo }), width, height, qty, arr, gap, x, y, ...wall };
}

/**
 * The extras this frame can have, the rest put back to plain (the workshop's rule, CON-84):
 * spacers and raised glass need a frame of its own outline; raised glass needs a solid panel
 * to stand on; a double line needs a frame.
 */
export function extrasOf(spec: Pick<MirrorSpec, "frame" | "fo"> & Partial<Pick<MirrorSpec, "fill" | "raised" | "double">>): Pick<MirrorSpec, "fill" | "raised" | "double"> {
  const panel = hasPanel(spec);
  const fill: FillId = panel && spec.fill === "open" ? "open" : "panel";
  return { fill, raised: panel && fill === "panel" && spec.raised === true, double: spec.frame !== "none" && spec.double === true };
}

/** whether the glass is held by spacers in an open frame */
export const isOpen = (spec: Partial<Pick<MirrorSpec, "frame" | "fo" | "fill">>) => hasPanel(spec) && spec.fill === "open";

/**
 * Where each spacer of an open frame sits, in metres: from a point on the glass's edge out to the
 * frame, along the line from the glass's centre. Spread evenly round the glass's edge.
 */
export function spacerPoints(spec: Outlined & Partial<Pick<MirrorSpec, "fill">>, n = N): [Pt, Pt][] {
  const count = spacerCount(spec);
  if (!count) return [];
  const glass = shapeOutline(spec, n), outer = outerOutline(spec, n);
  const cx = glass.reduce((t, p) => t + p[0], 0) / glass.length, cy = glass.reduce((t, p) => t + p[1], 0) / glass.length;
  const total = perimeter(glass), out: [Pt, Pt][] = [];
  let at = 0, i = 0;
  for (let k = 0; k < count; k++) {
    const want = (k / count) * total;
    // walk the glass's edge to the spacer's place
    let seg = Math.hypot(glass[(i + 1) % glass.length][0] - glass[i][0], glass[(i + 1) % glass.length][1] - glass[i][1]);
    while (at + seg < want && i < glass.length - 1) { at += seg; i++; seg = Math.hypot(glass[(i + 1) % glass.length][0] - glass[i][0], glass[(i + 1) % glass.length][1] - glass[i][1]); }
    const a = glass[i], b = glass[(i + 1) % glass.length], f = seg ? (want - at) / seg : 0;
    const p: Pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    out.push([p, rayHit([cx, cy], p, outer) ?? p]);
  }
  return out;
}

/**
 * An outline drawn `m` metres inside another, for a picture (the second line of a double frame,
 * the inner edge of an open frame): scaled about its middle, which is close enough for a drawing.
 */
export function insetOutline(pts: Pt[], m: number): Pt[] {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = Math.min(Math.max(...xs) - cx, Math.max(...ys) - cy);
  const k = half > m ? (half - m) / half : 0.5;
  return pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
}

/** where the ray from `from` through `through` first leaves the polygon, past `through` */
function rayHit(from: Pt, through: Pt, poly: Pt[]): Pt | null {
  const dx = through[0] - from[0], dy = through[1] - from[1];
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    const ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((x1 - from[0]) * ey - (y1 - from[1]) * ex) / den;
    const u = ((x1 - from[0]) * dy - (y1 - from[1]) * dx) / den;
    if (t >= 1 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return Number.isFinite(best) ? [from[0] + dx * best, from[1] + dy * best] : null;
}

/** How many spacers hold the glass of an open frame: one per SPACERS.every cm of its edge, at least SPACERS.least. */
export function spacerCount(spec: Outlined & Partial<Pick<MirrorSpec, "fill">>): number {
  if (!isOpen(spec)) return 0;
  return Math.max(SPACERS.least, Math.ceil((perimeter(shapeOutline(spec)) * 100) / SPACERS.every));
}

/**
 * Gives the frame another outline, keeping the glass about the size it was: going from a frame
 * that hugs the glass to a panel, the panel grows by the margin on each side; going back, the
 * mirror takes the glass's size. Returns a spec still to be normalized.
 */
export function withOutline(spec: MirrorSpec, fo: StudioOutlineId): MirrorSpec {
  if (fo === spec.fo) return spec;
  const up = (n: number) => Math.ceil(n / LIMITS.step) * LIMITS.step;
  if (fo === "follow") {
    // the glass as it sat in its panel, even when the frame is being taken off
    const g = spec.fo === "follow" ? glassSize(spec) : frameFit({ ...spec, fo: spec.fo });
    return { ...spec, fo, width: Math.round(g.w), height: Math.round(g.h) };
  }
  if (spec.fo !== "follow") return { ...spec, fo };
  const pm = Number.isFinite(spec.pm) ? spec.pm : PANEL.default;
  const width = up(spec.width + 2 * pm), height = up((isRound(spec.shape) ? spec.width : spec.height) + 2 * pm);
  const side = Math.max(width, height);
  return { ...spec, fo, pm, width: isSquareOutline(fo) ? side : width, height: isSquareOutline(fo) ? side : height };
}

/** Moves the mirror into a room: that room's wall colour, and its usual spot. */
export function enterRoom(spec: MirrorSpec, room: RoomId): MirrorSpec {
  const r = ROOMS[room];
  return normalize({ ...spec, room, wall: r.wall, floor: r.floor, mount: r.mount, x: 0, y: r.y });
}

/** Centre of each mirror of the row, in cm from the middle of the wall. */
export function centres(spec: Pick<MirrorSpec, "x" | "width" | "qty"> & Partial<Pick<MirrorSpec, "gap">>): number[] {
  const pitch = spec.width + (spec.gap ?? ROW_GAP);
  return Array.from({ length: spec.qty }, (_, i) => spec.x + (i - (spec.qty - 1) / 2) * pitch);
}

const N = 96;

type Outlined = Pick<MirrorSpec, "shape" | "width" | "height" | "custom"> & Partial<Pick<MirrorSpec, "frame" | "fo" | "pm" | "fill">>;

/** whether this mirror's frame is a panel of its own outline (else it hugs the glass) */
export const hasPanel = <T extends Partial<Pick<MirrorSpec, "frame" | "fo">>>(spec: T): spec is T & { frame: FrameId; fo: FrameOutlineId } =>
  !!spec.fo && spec.fo !== "follow" && !!spec.frame && spec.frame !== "none";

/** The outline of this spec's glass, in metres: its shape, or the visitor's own design, fitted in its panel if it has one. */
export const shapeOutline = (spec: Outlined, n = N): Pt[] =>
  hasPanel(spec) ? frameFit(spec as Outlined & { fo: FrameOutlineId }, n).glass : outline(spec.shape, spec.width, spec.height, n, spec.custom);

/** The outside of the mirror in metres: the panel when it has one, else the glass. */
export const outerOutline = (spec: Outlined, n = N): Pt[] =>
  hasPanel(spec) ? frameOutline(spec.fo as FrameOutlineId, spec.width, spec.height, n) : outline(spec.shape, spec.width, spec.height, n, spec.custom);

/** The glass's width and height in cm (the mirror's own, unless it sits in a panel). */
export function glassSize(spec: Outlined): { w: number; h: number } {
  if (!hasPanel(spec)) return { w: spec.width, h: isRound(spec.shape) ? spec.width : spec.height };
  const f = frameFit(spec as Outlined & { fo: FrameOutlineId });
  return { w: f.w, h: f.h };
}

/** A frame panel's outline in metres, centred on the origin, y up, in `n` points. */
export function frameOutline(fo: FrameOutlineId, widthCm: number, heightCm: number, n = N): Pt[] {
  const w = widthCm / 100, h = heightCm / 100;
  switch (fo) {
    case "rect": return outline("rect", widthCm, heightCm, n);
    case "square": return outline("rect", widthCm, widthCm, n);
    case "rounded": return rect(0, 0, w, h, Math.min(w, h) * 0.18, n).map(([x, y]) => [x, -y]);
    case "round": return outline("round", widthCm, widthCm, n);
    case "oval": return outline("oval", widthCm, heightCm, n);
    case "arch": return outline("arch", widthCm, heightCm, n);
    case "sun": return outline("sun", widthCm, widthCm, n);
    case "organic": return outline("organic", widthCm, heightCm, n);
    case "hex": return fit(polygon(6, 0, n), w, h).map(([x, y]) => [x, -y]);
    case "oct": return fit(polygon(8, 22.5, n), w, h).map(([x, y]) => [x, -y]);
  }
}

/** a regular polygon of `sides`, its first corner `turn` degrees round from the top, as n points clockwise from the top */
function polygon(sides: number, turn: number, n: number): Pt[] {
  const corners: Pt[] = Array.from({ length: sides }, (_, i) => {
    const a = ((turn + (360 * i) / sides) * Math.PI) / 180;
    return [Math.sin(a), -Math.cos(a)];
  });
  return resample([...corners, corners[0]], n + 1).slice(0, n);
}

const fits = new Map<string, { glass: Pt[]; outer: Pt[]; w: number; h: number }>();

/**
 * The glass inside a frame panel (CON-71): the largest copy of the glass's shape that stays at
 * least `pm` cm inside the panel's outline, centred. A shape with a fixed proportion (round, sun,
 * the visitor's design) keeps it; the others take the proportion of the space inside the panel.
 * Returns both outlines in metres (`n` points each) and the glass size in cm.
 */
export function frameFit(spec: Outlined & { fo: FrameOutlineId }, n = N) {
  const pm = spec.pm !== undefined && Number.isFinite(spec.pm) ? spec.pm : PANEL.default;
  const key = `${spec.fo}|${spec.shape}|${spec.width}|${spec.height}|${pm}|${n}|${spec.shape === "custom" && spec.custom ? encodeShape(spec.custom) : ""}`;
  const hit = fits.get(key);
  if (hit) return hit;
  const outer = frameOutline(spec.fo, spec.width, spec.height, n);
  const inner = offset(outer, -pm / 100);
  const xs = inner.map((p) => p[0]), ys = inner.map((p) => p[1]);
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const free = bh / bw;
  const aspect = isRound(spec.shape) ? 1
    : spec.shape === "custom" && spec.custom ? aspectOf(spec.custom)
    : spec.shape === "arch" ? Math.max(free, 0.55)
    : free;
  // the shape at 1 m wide, then the largest scale that keeps every point inside
  const unit = outline(spec.shape, 100, 100 * aspect, n, spec.custom);
  const inside = (k: number) => unit.every(([x, y]) => within(inner, [x * k, y * k + cy]));
  let lo = 0, hi = bw;
  for (let i = 0; i < 32; i++) { const mid = (lo + hi) / 2; if (inside(mid)) lo = mid; else hi = mid; }
  const out = { glass: unit.map(([x, y]) => [x * lo, y * lo + cy] as Pt), outer, w: lo * 100, h: lo * 100 * aspect };
  if (fits.size > 200) fits.clear();
  fits.set(key, out);
  return out;
}

/** whether a point lies inside a closed outline (even-odd rule) */
function within(pts: Pt[], [x, y]: Pt): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Outline in metres, centred on the origin, y pointing up, in `n` points. */
export function outline(shape: StudioShapeId, widthCm: number, heightCm: number, n = N, custom: CustomShape | null = null): Pt[] {
  const w = widthCm / 100, h = heightCm / 100;
  let pts: Pt[];
  switch (shape) {
    case "arch": pts = arch(0, 0, w, h, n); break;
    case "rect": pts = rect(0, 0, w, h, Math.min(w, h) * 0.04, n); break;
    case "round":
    case "oval": pts = ellipse(0, 0, w / 2, h / 2, n); break;
    case "sun": pts = fit(sun(0, 0, 1, n), w, h); break;
    case "organic": pts = fit(blob(0, 0, 1, 1, n), w, h); break;
    case "halfmoon": pts = halfMoon(0, 0, w, h, n); break;
    case "drop": pts = fit(drop(n), w, h); break;
    case "cloud": pts = fit(cloud(n), w, h); break;
    case "capsule": pts = capsule(0, 0, w, h, n); break;
    case "wavy": pts = wavy(0, 0, w, h, n); break;
    case "custom": pts = custom ? customPoints(custom, w, h, n) : rect(0, 0, w, h, Math.min(w, h) * 0.04, n); break;
  }
  return pts.map(([x, y]) => [x, -y]);
}

function fit(pts: Pt[], w: number, h: number): Pt[] {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return pts.map(([x, y]) => [((x - x0) / (x1 - x0) - 0.5) * w, ((y - y0) / (y1 - y0) - 0.5) * h]);
}

const signedArea = (pts: Pt[]) =>
  pts.reduce((sum, [x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    return sum + (x * ny - nx * y) / 2;
  }, 0);

export const area = (pts: Pt[]) => Math.abs(signedArea(pts));

export const perimeter = (pts: Pt[]) =>
  pts.reduce((sum, [x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    return sum + Math.hypot(nx - x, ny - y);
  }, 0);

/** the outward normal of the edge from a to b, for an outline turning `sign` */
function edgeNormal(a: Pt, b: Pt, sign: number): Pt | null {
  const tx = b[0] - a[0], ty = b[1] - a[1], len = Math.hypot(tx, ty);
  return len < 1e-9 ? null : [(sign * ty) / len, (-sign * tx) / len];
}

/**
 * Pushes every point outwards by d metres (inwards if negative), keeping the
 * same number of points in the same order (bands are built ring to ring).
 * - Corners are mitred: each edge stays exactly d from its offset, so a
 *   square corner stays square instead of being cut across (limited to
 *   twice d on a spike).
 * - Going inwards past a tight curve, the offset line would loop back over
 *   itself; those points are gathered onto one point instead, so a band
 *   never folds into bright triangles at a corner.
 */
export function offset(pts: Pt[], d: number): Pt[] {
  const sign = Math.sign(signedArea(pts)) || 1;
  const n = pts.length;
  const out: Pt[] = pts.map(([x, y], i) => {
    const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
    const n1 = edgeNormal(prev, pts[i], sign) ?? edgeNormal(prev, next, sign);
    const n2 = edgeNormal(pts[i], next, sign) ?? n1;
    if (!n1 || !n2) return [x, y];
    let mx = n1[0] + n2[0], my = n1[1] + n2[1];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-9) { mx = n1[0]; my = n1[1]; } else { mx /= ml; my /= ml; }
    // the miter: the bisector, lengthened so both edges end up d away
    const k = 1 / Math.max(0.5, mx * n1[0] + my * n1[1]);
    return [x + mx * d * k, y + my * d * k];
  });
  if (d < 0) unfold(pts, out, d);
  return out;
}

/**
 * A test for "is this point closer than r to some edge of the outline?".
 * unfold asks it for every point of an offset ring against every edge
 * (240 x 240 per ring, many rings per mirror), so the edges are laid out once
 * in a flat array, lengths are compared squared instead of through Math.hypot
 * (slow in V8), and the scan stops at the first edge close enough (CON-57).
 * It also jumps: from an edge whose start is D away, nothing less than D - r
 * further along the outline can be within r, so those edges are not looked at.
 */
function closerThan(pts: Pt[], r: number): (p: Pt) => boolean {
  const n = pts.length, e = new Float64Array(n * 5), end = new Float64Array(n);
  let run = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy, k = i * 5;
    e[k] = ax; e[k + 1] = ay; e[k + 2] = vx; e[k + 3] = vy; e[k + 4] = l2 ? 1 / l2 : 0;
    end[i] = run += Math.sqrt(l2);
  }
  const r2 = r * r;
  return ([x, y]) => {
    if (r <= 0) return false;
    for (let i = 0; i < n; ) {
      const k = i * 5, dx = x - e[k], dy = y - e[k + 1], vx = e[k + 2], vy = e[k + 3];
      const t = Math.max(0, Math.min(1, (dx * vx + dy * vy) * e[k + 4]));
      const ex = dx - t * vx, ey = dy - t * vy;
      if (ex * ex + ey * ey < r2) return true;
      // the last place along the outline that is surely too far; the hair's width covers rounding
      const clear = (i ? end[i - 1] : 0) + Math.sqrt(dx * dx + dy * dy) - r - 1e-9;
      do i++; while (i < n && end[i] <= clear);
    }
    return false;
  };
}

/**
 * Going inwards past a curve tighter than the offset, the offset line loops
 * back over itself, and the points on that loop end up closer to the
 * outline than the offset distance. Each run of such points is moved onto
 * the point where the good offset lines either side of it cross, so the
 * line turns one clean corner there instead of folding.
 */
function unfold(src: Pt[], out: Pt[], d: number) {
  const n = src.length;
  const bad = out.map(closerThan(src, Math.abs(d) - 1e-5));
  if (!bad.includes(true) || !bad.includes(false)) return;
  const at = (i: number) => out[((i % n) + n) % n];
  const isBad = (i: number) => bad[((i % n) + n) % n];
  const fixed = out.slice();
  for (let i = 0; i < n; i++) {
    if (!isBad(i) || isBad(i - 1)) continue;
    let end = i;
    while (isBad(end + 1)) end++;
    // q and r are the good points either side; p and t carry the lines on
    const q = at(i - 1), r = at(end + 1);
    const p = isBad(i - 2) ? q : at(i - 2), t = isBad(end + 2) ? r : at(end + 2);
    const d1x = q[0] - p[0], d1y = q[1] - p[1], d2x = t[0] - r[0], d2y = t[1] - r[1];
    const den = d1x * d2y - d1y * d2x;
    let c: Pt = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2];
    if (Math.abs(den) > 1e-14) {
      const u = ((r[0] - q[0]) * d2y - (r[1] - q[1]) * d2x) / den;
      const x: Pt = [q[0] + u * d1x, q[1] + u * d1y];
      // only trust the crossing if it lies near the gap it closes
      if (Math.hypot(x[0] - c[0], x[1] - c[1]) < Math.max(Math.abs(d), Math.hypot(q[0] - r[0], q[1] - r[1]))) c = x;
    }
    for (let k = i; k <= end; k++) fixed[((k % n) + n) % n] = c;
  }
  fixed.forEach((p, i) => { out[i] = p; });
}

// ── weight ──────────────────────────────────────────────────
// An estimate to plan the fixing, not a quote. Assumptions are spelled out
// so the workshop can correct them in one place.

/** A floor mirror leans this far back against the wall, in radians. */
export const LEAN = (7 * Math.PI) / 180;

type Stand = Pick<MirrorSpec, "mount" | "height" | "y"> & Partial<Pick<MirrorSpec, "room" | "x" | "width" | "qty" | "gap" | "ww" | "wh">>;

/**
 * From this height (cm) a floor mirror is full-length: it stands on the floor, never on a
 * dresser or a console, where a client could not see it whole (CON-287). The salon's counter
 * runs the whole wall and takes any mirror (CON-127).
 */
export const FULL_LENGTH = 150;

/**
 * Where a floor mirror (or row) stands against the furniture under the wall, in cm:
 * "on" its top when the whole row fits on it and under the ceiling, "beside" it on the
 * floor when it would not (too wide, too tall, full-length, or a basin in the way),
 * "clear" when it does not meet the furniture at all. Never through it.
 */
export function floorStand(spec: Stand): { at: "on" | "beside" | "clear"; top: number } {
  const none = { at: "clear" as const, top: 0 };
  if (spec.mount !== "floor" || !spec.room || spec.x === undefined || !spec.width) return none;
  const f = furnitureOf(spec.room, wallOf(spec));
  if (!f) return none;
  const w = setSize({ width: spec.width, height: spec.height, qty: spec.qty ?? 1, gap: spec.gap, mount: "floor" }).w;
  const lo = spec.x - w / 2, hi = spec.x + w / 2;
  if (hi <= f.x - f.w / 2 || lo >= f.x + f.w / 2) return none;
  const onTop = spec.room !== "bath" && (spec.room === "salon" || spec.height < FULL_LENGTH)
    && lo >= f.x - f.w / 2 - 1 && hi <= f.x + f.w / 2 + 1 && f.top + spec.height <= roomBox(spec).height - MARGIN;
  return { at: onTop ? "on" : "beside", top: f.top };
}

/** Where a mirror sits: its bottom edge height, its distance from the wall, its lean (all m, rad). */
export function placement(spec: Stand) {
  const h = spec.height / 100;
  if (spec.mount === "floor") {
    // on the furniture it leans on the wall from its top, as it would on the floor
    const stand = floorStand(spec);
    return { base: stand.at === "on" ? stand.top / 100 + 0.004 : 0.012, z: h * Math.sin(LEAN) + 0.03, lean: -LEAN };
  }
  return { base: spec.y / 100, z: 0.02, lean: 0 };
}

/** How far the glass face stands in front of the mirror's back, in m. */
export const glassDepth = (framed: boolean) => (framed ? FRAME_DEPTH * 0.55 : 0.0145);

export const GLASS_THICKNESS = 0.005; // m
export const GLASS_DENSITY = 2500; // kg/m³, soda-lime glass
export const FRAME_DEPTH = 0.032; // m, from the wall
/** m, seen from the front. thin: the atelier's strip, a little wider than a ballpoint pen; the others are for designs saved before 2026-12-30 */
export const FRAME_WIDTH: Record<ThicknessId, number> = { thin: 0.01, regular: 0.025, wide: 0.045 };

/** kg/m³, and how much of the section is material (metal frames are hollow profiles). */
const FRAME_MATERIAL: Record<FrameId, { density: number; fill: number }> = {
  brass: { density: 8500, fill: 0.2 },
  silver: { density: 2700, fill: 0.2 },
  oak: { density: 720, fill: 1 },
  walnut: { density: 650, fill: 1 },
  black: { density: 7850, fill: 0.2 },
};

/** m and kg/m³: a frame panel is cut from 12 mm board (MDF, veneered or painted); an assumption for the workshop to correct */
export const PANEL_THICKNESS = 0.012;
const PANEL_DENSITY = 750;

export function measure(spec: MirrorSpec) {
  const pts = shapeOutline(spec);
  const glassArea = area(pts);
  const glassKg = glassArea * GLASS_THICKNESS * GLASS_DENSITY;
  let frameKg = 0, panelKg = 0;
  if (spec.frame !== "none") {
    const m = FRAME_MATERIAL[spec.frame];
    const outer = outerOutline(spec);
    frameKg = perimeter(outer) * FRAME_WIDTH[spec.thickness] * FRAME_DEPTH * m.density * m.fill;
    if (spec.double) frameKg *= 2;
    // an open frame has no panel, only its spacers (light, left out)
    if (hasPanel(spec) && !isOpen(spec)) panelKg = Math.max(0, area(outer) - glassArea) * PANEL_THICKNESS * PANEL_DENSITY;
  }
  const weightKg = glassKg + frameKg + panelKg;
  return { glassArea, weightKg, totalKg: weightKg * spec.qty };
}

// ── a configuration in a link ───────────────────────────────

export function toQuery(spec: MirrorSpec): string {
  const q = new URLSearchParams({
    r: spec.room, c: wallParam(spec.wall), s: spec.shape, w: String(spec.width), h: String(spec.height),
    f: spec.frame, t: spec.thickness, g: spec.glass, l: spec.led, k: spec.tone, m: spec.mount,
    x: String(spec.x), y: String(spec.y), q: String(spec.qty),
  });
  if (spec.floor !== ROOMS[spec.room].floor) q.set("fl", spec.floor);
  if (spec.decor !== "styled") q.set("dc", spec.decor);
  if (spec.style !== "moderne") q.set("st", spec.style);
  if (spec.bevel) q.set("b", "1");
  if (spec.antifog) q.set("fog", "1");
  if (spec.qty > 1 && spec.arr !== "row") q.set("arr", spec.arr);
  if (spec.qty > 1 && spec.gap !== ROW_GAP) q.set("gap", String(spec.gap));
  if (spec.shape === "custom" && spec.custom) q.set("p", encodeShape(spec.custom));
  // a frame of its own outline (ADR 0010): absent, the frame hugs the glass as in every older link
  if (hasPanel(spec)) { q.set("fo", spec.fo); if (spec.pm !== PANEL.default) q.set("pm", String(spec.pm)); }
  // frame extras (CON-84): each absent in every older link, and absent means plain
  if (isOpen(spec)) q.set("ff", "open");
  if (spec.raised) q.set("gr", "1");
  if (spec.double) q.set("fd", "1");
  if (spec.ww !== DEFAULT_WALL_SIZE.ww || spec.wh !== DEFAULT_WALL_SIZE.wh) { q.set("ww", String(spec.ww)); q.set("wh", String(spec.wh)); }
  return q.toString();
}

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const num = (value: string | null, fallback: number) => {
  const n = Number(value);
  return value !== null && value !== "" && Number.isFinite(n) ? n : fallback;
};

/** Reads a link. Anything missing or invalid falls back to a safe value. */
export function fromQuery(link: URLSearchParams): MirrorSpec {
  const q = toCurrentLink(link);
  const d = DEFAULT_SPEC;
  const room = pick(q.get("r"), roomIds, d.room);
  const place = ROOMS[room];
  return normalize({
    room,
    wall: parseWall(q.get("c")) ?? place.wall,
    floor: pick(q.get("fl"), floorIds, place.floor),
    decor: pick(q.get("dc"), decorIds, d.decor),
    style: pick(q.get("st"), styleIds, d.style),
    shape: pick(q.get("s"), studioShapeIds, d.shape),
    custom: decodeShape(q.get("p")),
    width: num(q.get("w"), d.width),
    height: num(q.get("h"), d.height),
    frame: pick(q.get("f"), studioFrameIds, d.frame),
    fo: pick(q.get("fo"), studioOutlineIds, d.fo),
    pm: num(q.get("pm"), d.pm),
    fill: pick(q.get("ff"), fillIds, d.fill),
    raised: q.get("gr") === "1",
    double: q.get("fd") === "1",
    thickness: pick(q.get("t"), thicknessIds, d.thickness),
    glass: pick(q.get("g"), glassIds, d.glass),
    bevel: q.get("b") === "1",
    led: pick(q.get("l"), ledIds, d.led),
    tone: pick(q.get("k"), toneIds, d.tone),
    antifog: q.get("fog") === "1",
    mount: pick(q.get("m"), mountIds, place.mount),
    x: num(q.get("x"), 0),
    y: num(q.get("y"), place.y),
    qty: num(q.get("q"), 1),
    arr: pick(q.get("arr"), arrangements, d.arr),
    gap: num(q.get("gap"), d.gap),
    ww: num(q.get("ww"), d.ww),
    wh: num(q.get("wh"), d.wh),
  });
}

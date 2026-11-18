// The real mirror: its outline in metres, where it can go, its surface, its
// weight, and how a configuration travels in a link. No rendering here, so
// all of it is tested.

import { ROOMS, ROOM_SIZE, type RoomId, type WallId, roomIds, wallIds } from "./rooms";
import { type FrameId, type GlassId, type ShapeId, frameIds, glassIds, shapeIds } from "./site";
import { type Pt, arch, blob, ellipse, rect, sun } from "./sketch";

export const mountIds = ["wall", "floor"] as const;
export type MountId = (typeof mountIds)[number];
export const studioFrameIds = [...frameIds, "none"] as const;
export type StudioFrameId = FrameId | "none";
export const thicknessIds = ["thin", "regular", "wide"] as const;
export type ThicknessId = (typeof thicknessIds)[number];
export const ledIds = ["none", "back", "front"] as const;
export type LedId = (typeof ledIds)[number];
export const toneIds = ["warm", "neutral", "cool"] as const;
export type ToneId = (typeof toneIds)[number];

export type MirrorSpec = {
  room: RoomId;
  wall: WallId;
  shape: ShapeId;
  /** centimetres */
  width: number;
  /** centimetres */
  height: number;
  frame: StudioFrameId;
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
  /** how many identical mirrors in a row */
  qty: number;
};

export const LIMITS = { width: [30, 140], height: [30, 200], step: 5, qty: [1, 4] } as const;
/** cm between two mirrors of a row */
export const ROW_GAP = 40;
/** cm kept free at the ceiling and at each end of the wall */
const MARGIN = 10;

export const DEFAULT_SPEC: MirrorSpec = {
  room: "living", wall: "cream", shape: "arch", width: 80, height: 160, frame: "brass", thickness: "regular",
  glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 100, qty: 1,
};

/** Shapes drawn from a single radius: their height always follows their width. */
export const isRound = (shape: ShapeId) => shape === "round" || shape === "sun";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clampStep = (n: number, [min, max]: readonly [number, number]) =>
  clamp(Math.round(n / LIMITS.step) * LIMITS.step, min, max);

export const rowWidth = (spec: Pick<MirrorSpec, "width" | "qty">) => spec.qty * spec.width + (spec.qty - 1) * ROW_GAP;

/** How far the bottom edge of a hung mirror can go, in cm from the floor. */
export function heightRange(spec: Pick<MirrorSpec, "room" | "height">): [number, number] {
  const top = ROOM_SIZE.height - MARGIN - spec.height;
  const low = ROOMS[spec.room].surface + 5;
  // a mirror too tall for the space above the furniture comes down in front of it
  return [Math.max(5, Math.min(low, top)), Math.max(5, top)];
}

/** How far the centre can slide left or right, in cm. */
export const slideRange = (spec: Pick<MirrorSpec, "width" | "qty">) =>
  Math.max(0, Math.floor(ROOM_SIZE.width / 2 - MARGIN - rowWidth(spec) / 2));

/** Brings any spec back inside what fits the workshop and the wall. */
export function normalize(spec: MirrorSpec): MirrorSpec {
  const width = clampStep(spec.width, LIMITS.width);
  let height = clampStep(spec.height, LIMITS.height);
  if (isRound(spec.shape)) height = width;
  // an arch is a half circle on top of a rectangle: it cannot be flatter than that half circle
  if (spec.shape === "arch") height = Math.max(height, clampStep(width / 2 + LIMITS.step, LIMITS.height));

  let qty = clamp(Math.round(spec.qty), LIMITS.qty[0], LIMITS.qty[1]);
  while (qty > 1 && rowWidth({ width, qty }) > ROOM_SIZE.width - 2 * MARGIN) qty--;

  const [low, high] = heightRange({ room: spec.room, height });
  const y = spec.mount === "floor" ? 0 : clamp(Math.round(spec.y), low, high);
  const reach = slideRange({ width, qty });
  const x = clamp(Math.round(spec.x), -reach, reach);
  return { ...spec, width, height, qty, x, y };
}

/** Moves the mirror into a room: that room's wall colour, and its usual spot. */
export function enterRoom(spec: MirrorSpec, room: RoomId): MirrorSpec {
  const r = ROOMS[room];
  return normalize({ ...spec, room, wall: r.wall, mount: r.mount, x: 0, y: r.y });
}

/** Centre of each mirror of the row, in cm from the middle of the wall. */
export function centres(spec: Pick<MirrorSpec, "x" | "width" | "qty">): number[] {
  const pitch = spec.width + ROW_GAP;
  return Array.from({ length: spec.qty }, (_, i) => spec.x + (i - (spec.qty - 1) / 2) * pitch);
}

const N = 96;

/** Outline in metres, centred on the origin, y pointing up, in `n` points. */
export function outline(shape: ShapeId, widthCm: number, heightCm: number, n = N): Pt[] {
  const w = widthCm / 100, h = heightCm / 100;
  let pts: Pt[];
  switch (shape) {
    case "arch": pts = arch(0, 0, w, h, n); break;
    case "rect": pts = rect(0, 0, w, h, Math.min(w, h) * 0.04, n); break;
    case "round":
    case "oval": pts = ellipse(0, 0, w / 2, h / 2, n); break;
    case "sun": pts = fit(sun(0, 0, 1, n), w, h); break;
    case "organic": pts = fit(blob(0, 0, 1, 1, n), w, h); break;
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

/** Pushes every point outwards by d metres (inwards if negative). */
export function offset(pts: Pt[], d: number): Pt[] {
  const sign = Math.sign(signedArea(pts)) || 1;
  const n = pts.length;
  return pts.map(([x, y], i) => {
    const [ax, ay] = pts[(i - 1 + n) % n], [bx, by] = pts[(i + 1) % n];
    const tx = bx - ax, ty = by - ay, len = Math.hypot(tx, ty) || 1;
    return [x + (sign * ty * d) / len, y - (sign * tx * d) / len];
  });
}

// ── weight ──────────────────────────────────────────────────
// An estimate to plan the fixing, not a quote. Assumptions are spelled out
// so the workshop can correct them in one place.

/** A floor mirror leans this far back against the wall, in radians. */
export const LEAN = (7 * Math.PI) / 180;

/** Where a mirror sits: its bottom edge height, its distance from the wall, its lean (all m, rad). */
export function placement(spec: Pick<MirrorSpec, "mount" | "height" | "y">) {
  const h = spec.height / 100;
  if (spec.mount === "floor") return { base: 0.012, z: h * Math.sin(LEAN) + 0.03, lean: -LEAN };
  return { base: spec.y / 100, z: 0.02, lean: 0 };
}

/** How far the glass face stands in front of the mirror's back, in m. */
export const glassDepth = (framed: boolean) => (framed ? FRAME_DEPTH * 0.55 : 0.0145);

export const GLASS_THICKNESS = 0.005; // m
export const GLASS_DENSITY = 2500; // kg/m³, soda-lime glass
export const FRAME_DEPTH = 0.032; // m, from the wall
/** m, seen from the front */
export const FRAME_WIDTH: Record<ThicknessId, number> = { thin: 0.014, regular: 0.025, wide: 0.045 };

/** kg/m³, and how much of the section is material (metal frames are hollow profiles). */
const FRAME_MATERIAL: Record<FrameId, { density: number; fill: number }> = {
  brass: { density: 8500, fill: 0.2 },
  oak: { density: 720, fill: 1 },
  walnut: { density: 650, fill: 1 },
  black: { density: 7850, fill: 0.2 },
};

export function measure(spec: MirrorSpec) {
  const pts = outline(spec.shape, spec.width, spec.height);
  const glassArea = area(pts);
  const glassKg = glassArea * GLASS_THICKNESS * GLASS_DENSITY;
  let frameKg = 0;
  if (spec.frame !== "none") {
    const m = FRAME_MATERIAL[spec.frame];
    frameKg = perimeter(pts) * FRAME_WIDTH[spec.thickness] * FRAME_DEPTH * m.density * m.fill;
  }
  const weightKg = glassKg + frameKg;
  return { glassArea, weightKg, totalKg: weightKg * spec.qty };
}

// ── a configuration in a link ───────────────────────────────

export function toQuery(spec: MirrorSpec): string {
  const q = new URLSearchParams({
    r: spec.room, c: spec.wall, s: spec.shape, w: String(spec.width), h: String(spec.height),
    f: spec.frame, t: spec.thickness, g: spec.glass, l: spec.led, k: spec.tone, m: spec.mount,
    x: String(spec.x), y: String(spec.y), q: String(spec.qty),
  });
  if (spec.bevel) q.set("b", "1");
  if (spec.antifog) q.set("fog", "1");
  return q.toString();
}

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const num = (value: string | null, fallback: number) => {
  const n = Number(value);
  return value !== null && value !== "" && Number.isFinite(n) ? n : fallback;
};

/** Reads a link. Anything missing or invalid falls back to a safe value. */
export function fromQuery(q: URLSearchParams): MirrorSpec {
  const d = DEFAULT_SPEC;
  const room = pick(q.get("r"), roomIds, d.room);
  const place = ROOMS[room];
  return normalize({
    room,
    wall: pick(q.get("c"), wallIds, place.wall),
    shape: pick(q.get("s"), shapeIds, d.shape),
    width: num(q.get("w"), d.width),
    height: num(q.get("h"), d.height),
    frame: pick(q.get("f"), studioFrameIds, d.frame),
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
  });
}

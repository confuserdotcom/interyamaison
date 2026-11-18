// The real mirror: its outline in metres, where it can go, its surface, its
// weight, and how a configuration travels in a link. No rendering here, so
// all of it is tested.

import { ROOMS, ROOM_SIZE, type RoomId, type WallId, roomIds, wallIds } from "./rooms";
import { type FrameId, type GlassId, type ShapeId, frameIds, glassIds, shapeIds } from "./site";
import { type CustomShape, aspectOf, customPoints, decodeShape, encodeShape, widthRange } from "./customOutline";
import { type Pt, arch, blob, ellipse, rect, sun } from "./sketch";

/** the catalogue's shapes, and the visitor's own design */
export const studioShapeIds = [...shapeIds, "custom"] as const;
export type StudioShapeId = ShapeId | "custom";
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
  shape: StudioShapeId;
  /** the visitor's own outline, kept when another shape is picked so it can be picked again */
  custom: CustomShape | null;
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
  /** the visitor's wall, in cm: its width and its height (floor to ceiling) */
  wallW: number;
  wallH: number;
};

export const LIMITS = {
  width: [30, 140], height: [30, 200], step: 5, qty: [1, 4],
  /** the wall typed in, in cm */
  wallW: [150, 800], wallH: [200, 400],
} as const;
/** cm between two mirrors of a row */
export const ROW_GAP = 40;
/** cm kept free at the ceiling and at each end of the wall */
const MARGIN = 10;

export const DEFAULT_SPEC: MirrorSpec = {
  room: "living", wall: "cream", shape: "arch", width: 80, height: 160, frame: "brass", thickness: "regular",
  custom: null, glass: "clear", bevel: false, led: "none", tone: "warm", antifog: false, mount: "wall", x: 0, y: 100, qty: 1,
  wallW: ROOM_SIZE.width, wallH: ROOM_SIZE.height,
};

/** Shapes drawn from a single radius: their height always follows their width. */
export const isRound = (shape: StudioShapeId) => shape === "round" || shape === "sun";

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const clampStep = (n: number, [min, max]: readonly [number, number]) =>
  clamp(Math.round(n / LIMITS.step) * LIMITS.step, min, max);

export const rowWidth = (spec: Pick<MirrorSpec, "width" | "qty">) => spec.qty * spec.width + (spec.qty - 1) * ROW_GAP;

/** The widest and tallest one mirror can be on this wall, in cm. */
export function sizeLimits(spec: Pick<MirrorSpec, "wallW" | "wallH">) {
  return {
    width: [LIMITS.width[0], Math.min(LIMITS.width[1], spec.wallW - 2 * MARGIN)] as const,
    // room above it for the ceiling margin, and 5 cm off the floor
    height: [LIMITS.height[0], Math.min(LIMITS.height[1], spec.wallH - MARGIN - 5)] as const,
  };
}

/** How far the bottom edge of a hung mirror can go, in cm from the floor. */
export function heightRange(spec: Pick<MirrorSpec, "room" | "height" | "wallH">): [number, number] {
  const top = spec.wallH - MARGIN - spec.height;
  const low = ROOMS[spec.room].surface + 5;
  // a mirror too tall for the space above the furniture comes down in front of it
  return [Math.max(5, Math.min(low, top)), Math.max(5, top)];
}

/** How far the centre can slide left or right, in cm. */
export const slideRange = (spec: Pick<MirrorSpec, "width" | "qty" | "wallW">) =>
  Math.max(0, Math.floor(spec.wallW / 2 - MARGIN - rowWidth(spec) / 2));

/** Brings any spec back inside what fits the workshop and the wall. */
export function normalize(spec: MirrorSpec): MirrorSpec {
  const wallW = clampStep(Number.isFinite(spec.wallW) ? spec.wallW : ROOM_SIZE.width, LIMITS.wallW);
  const wallH = clampStep(Number.isFinite(spec.wallH) ? spec.wallH : ROOM_SIZE.height, LIMITS.wallH);
  const fit = sizeLimits({ wallW, wallH });
  // the visitor's own design keeps its proportions: its height follows its width
  const custom = spec.custom ?? null;
  const shape = spec.shape === "custom" && !custom ? DEFAULT_SPEC.shape : spec.shape;
  if (shape === "custom" && custom) {
    const [lo, hi] = widthRange(custom, fit);
    const width = clamp(Math.round(spec.width), Math.min(lo, hi), hi);
    const height = clamp(Math.round(width * aspectOf(custom)), fit.height[0], fit.height[1]);
    return place({ ...spec, shape, custom, width, height, wallW, wallH });
  }
  let width = clampStep(spec.width, fit.width);
  let height = clampStep(spec.height, fit.height);
  // a round mirror is as tall as it is wide: on a low wall its width gives way
  if (isRound(spec.shape)) height = width = Math.min(width, fit.height[1]);
  // an arch is a half circle on top of a rectangle: it cannot be flatter than that half circle
  if (spec.shape === "arch") height = Math.max(height, clampStep(width / 2 + LIMITS.step, fit.height));

  return place({ ...spec, shape, custom, width, height, wallW, wallH });
}

/** The row and its spot on the wall, once the mirror's size is settled. */
function place(spec: MirrorSpec): MirrorSpec {
  const { width, height, wallW, wallH } = spec;
  let qty = clamp(Math.round(spec.qty), LIMITS.qty[0], LIMITS.qty[1]);
  while (qty > 1 && rowWidth({ width, qty }) > wallW - 2 * MARGIN) qty--;

  const [low, high] = heightRange({ room: spec.room, height, wallH });
  const y = spec.mount === "floor" ? 0 : clamp(Math.round(spec.y), low, high);
  const reach = slideRange({ width, qty, wallW });
  const x = clamp(Math.round(spec.x), -reach, reach);
  return { ...spec, qty, x, y };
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

/** The outline of this spec's mirror: its shape, or the visitor's own design. */
export const shapeOutline = (spec: Pick<MirrorSpec, "shape" | "width" | "height" | "custom">, n = N) =>
  outline(spec.shape, spec.width, spec.height, n, spec.custom);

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

/** distance from a point to the closest edge of a closed outline */
function distanceTo(pts: Pt[], [x, y]: Pt): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * vx, y - ay - t * vy));
  }
  return best;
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
  const bad = out.map((p) => distanceTo(src, p) < Math.abs(d) - 1e-5);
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
  const pts = shapeOutline(spec);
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
  // the wall size only travels when it is not the usual one, so older links stay as they were
  if (spec.wallW !== ROOM_SIZE.width) q.set("ww", String(spec.wallW));
  if (spec.wallH !== ROOM_SIZE.height) q.set("wh", String(spec.wallH));
  if (spec.shape === "custom" && spec.custom) q.set("p", encodeShape(spec.custom));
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
    shape: pick(q.get("s"), studioShapeIds, d.shape),
    custom: decodeShape(q.get("p")),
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
    wallW: num(q.get("ww"), ROOM_SIZE.width),
    wallH: num(q.get("wh"), ROOM_SIZE.height),
  });
}

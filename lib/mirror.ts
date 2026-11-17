// The real mirror: its outline in metres, its surface, its weight, and how a
// configuration travels in a link. No rendering here, so all of it is tested.

import { type FrameId, type GlassId, type ShapeId, frameIds, glassIds, shapeIds } from "./site";
import { type Pt, arch, blob, ellipse, rect, sun } from "./sketch";

export const mountIds = ["wall", "floor"] as const;
export type MountId = (typeof mountIds)[number];

export type MirrorSpec = {
  shape: ShapeId;
  /** centimetres */
  width: number;
  /** centimetres */
  height: number;
  frame: FrameId;
  glass: GlassId;
  led: boolean;
  antifog: boolean;
  mount: MountId;
};

export const LIMITS = { width: [30, 140], height: [30, 200], step: 5 } as const;

export const DEFAULT_SPEC: MirrorSpec = {
  shape: "arch", width: 80, height: 160, frame: "brass", glass: "clear", led: false, antifog: false, mount: "wall",
};

/** Shapes drawn from a single radius: their height always follows their width. */
export const isRound = (shape: ShapeId) => shape === "round" || shape === "sun";

const clampStep = (n: number, [min, max]: readonly [number, number]) =>
  Math.min(max, Math.max(min, Math.round(n / LIMITS.step) * LIMITS.step));

/** Brings any spec back inside what the workshop can make. */
export function normalize(spec: MirrorSpec): MirrorSpec {
  const width = clampStep(spec.width, LIMITS.width);
  let height = clampStep(spec.height, LIMITS.height);
  if (isRound(spec.shape)) height = width;
  // an arch is a half circle on top of a rectangle: it cannot be flatter than that half circle
  if (spec.shape === "arch") height = Math.max(height, clampStep(width / 2 + LIMITS.step, LIMITS.height));
  return { ...spec, width, height };
}

const N = 96;

/** Outline in metres, centred on the origin, y pointing up. */
export function outline(shape: ShapeId, widthCm: number, heightCm: number): Pt[] {
  const w = widthCm / 100, h = heightCm / 100;
  let pts: Pt[];
  switch (shape) {
    case "arch": pts = arch(0, 0, w, h, N); break;
    case "rect": pts = rect(0, 0, w, h, Math.min(w, h) * 0.04, N); break;
    case "round":
    case "oval": pts = ellipse(0, 0, w / 2, h / 2, N); break;
    case "sun": pts = fit(sun(0, 0, 1, N), w, h); break;
    case "organic": pts = fit(blob(0, 0, 1, 1, N), w, h); break;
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

export const GLASS_THICKNESS = 0.005; // m
export const GLASS_DENSITY = 2500; // kg/m³, soda-lime glass
export const FRAME_WIDTH = 0.025; // m, seen from the front
export const FRAME_DEPTH = 0.032; // m, from the wall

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
  const frameLength = perimeter(pts);
  const m = FRAME_MATERIAL[spec.frame];
  const glassKg = glassArea * GLASS_THICKNESS * GLASS_DENSITY;
  const frameKg = frameLength * FRAME_WIDTH * FRAME_DEPTH * m.density * m.fill;
  return { glassArea, frameLength, weightKg: glassKg + frameKg };
}

// ── a configuration in a link ───────────────────────────────

export function toQuery(spec: MirrorSpec): string {
  const q = new URLSearchParams({
    s: spec.shape, w: String(spec.width), h: String(spec.height), f: spec.frame, g: spec.glass, m: spec.mount,
  });
  if (spec.led) q.set("led", "1");
  if (spec.antifog) q.set("fog", "1");
  return q.toString();
}

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const num = (value: string | null, fallback: number) => {
  const n = Number(value);
  return value !== null && Number.isFinite(n) ? n : fallback;
};

/** Reads a link. Anything missing or invalid falls back to the default. */
export function fromQuery(q: URLSearchParams): MirrorSpec {
  const d = DEFAULT_SPEC;
  return normalize({
    shape: pick(q.get("s"), shapeIds, d.shape),
    width: num(q.get("w"), d.width),
    height: num(q.get("h"), d.height),
    frame: pick(q.get("f"), frameIds, d.frame),
    glass: pick(q.get("g"), glassIds, d.glass),
    mount: pick(q.get("m"), mountIds, d.mount),
    led: q.get("led") === "1",
    antifog: q.get("fog") === "1",
  });
}

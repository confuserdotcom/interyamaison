/**
 * "Me in front of it": what a person standing in front of the mirror sees of
 * themselves. Plane-mirror geometry, seen from the side: the person's eye is
 * reflected about the glass, and a point of their body shows in the glass
 * when the line from that reflected eye to the point crosses the glass.
 *
 * For a mirror hung flat on the wall this gives the textbook result: you see
 * the heights between `2·bottom − eye` and `2·top − eye`, however far you
 * stand. A leaning floor mirror is handled the same way, about its tilted
 * plane, and there the distance matters.
 *
 * Pure, so it is tested; the figure and the eye view live in
 * components/studio.
 */

import { type MirrorSpec, centres, glassDepth, placement, shapeOutline } from "./mirror";
import type { RoomId } from "./rooms";

/** Eye height as a share of a person's height. */
export const EYE = 0.936;
/** cm, the height slider */
export const PERSON = { min: 100, max: 200, step: 1 } as const;
export const presetIds = ["child", "adult", "tall"] as const;
export type PresetId = (typeof presetIds)[number];
export const PRESETS: Record<PresetId, number> = { child: 120, adult: 165, tall: 185 };
export const MAX_PEOPLE = 3;

/**
 * m from the wall to where the person stands. About a metre; in the salon the
 * barber chairs stand in front of the mirrors, so the person stands behind them.
 */
export function standDistance(room: RoomId): number {
  return room === "salon" ? 1.7 : 1;
}

type Spec = Pick<MirrorSpec, "shape" | "width" | "height" | "mount" | "y" | "frame" | "x" | "qty" | "ww" | "custom"> & Partial<Pick<MirrorSpec, "room" | "gap" | "wh" | "fo" | "pm">>;

/** A point seen from the side: height above the floor and distance from the wall, both in m. */
export type Side = { y: number; z: number };

/**
 * The glass on the vertical line through the mirror's centre, seen from the
 * side: its lowest and highest points. That line is the one a person standing
 * in front of the middle of the mirror sees themselves in.
 */
export function glassLine(spec: Spec): { bottom: Side; top: Side } {
  const pts = shapeOutline(spec);
  // where the outline crosses x = 0
  const ys: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    if (x0 === 0) ys.push(y0);
    if ((x0 < 0 && x1 > 0) || (x0 > 0 && x1 < 0)) ys.push(y0 + ((y1 - y0) * (0 - x0)) / (x1 - x0));
  }
  const half = spec.height / 200;
  const lo = Math.min(...ys) + half, hi = Math.max(...ys) + half;
  const { base, z, lean } = placement(spec);
  const c = Math.cos(lean), s = Math.sin(lean);
  const d = glassDepth(spec.frame !== "none");
  // the mirror's own frame (y up its face, d out of it) turned by its lean, as in lib/closeup.ts
  const at = (yl: number): Side => ({ y: base + yl * c - d * s, z: z + yl * s + d * c });
  return { bottom: at(lo), top: at(hi) };
}

/**
 * The part of the body, in cm from the floor, that a person `heightCm` tall
 * standing `distance` m from the wall sees in the glass; null when they see
 * none of themselves.
 */
export function visibleRange(spec: Spec, heightCm: number, distance: number): { from: number; to: number } | null {
  const h = heightCm / 100;
  const { bottom, top } = glassLine(spec);
  // the glass plane's normal, pointing into the room
  const ty = top.y - bottom.y, tz = top.z - bottom.z;
  const len = Math.hypot(ty, tz);
  const ny = -tz / len, nz = ty / len;
  // the eye, reflected about that plane
  const ey = EYE * h, ez = distance;
  const k = 2 * ((ey - bottom.y) * ny + (ez - bottom.z) * nz);
  const ry = ey - k * ny, rz = ez - k * nz;
  // follow the line from the reflected eye through each end of the glass to the person's own line
  const hit = (g: Side) => ry + ((g.y - ry) * (distance - rz)) / (g.z - rz);
  const a = hit(bottom), b = hit(top);
  const from = Math.max(0, Math.min(a, b)), to = Math.min(h, Math.max(a, b));
  if (to - from < 0.01) return null;
  return { from: from * 100, to: to * 100 };
}

/** Parts of the body, from the feet up, as a share of the person's height. */
export const PARTS = [
  ["feet", 0.02], ["knees", 0.285], ["hips", 0.53], ["waist", 0.6], ["chest", 0.72],
  ["shoulders", 0.818], ["chin", 0.87], ["eyes", EYE], ["head", 0.99],
] as const;
export type PartId = (typeof PARTS)[number][0];

export type Seen =
  | { kind: "none" }
  | { kind: "whole" }
  /** the glass starts above the chin: only the eyes and the top of the head */
  | { kind: "top" }
  /** the face is in the glass: from `from` down to `to` */
  | { kind: "span"; from: PartId; to: PartId }
  /** the glass ends below the eyes: no face, from `from` down to `to` */
  | { kind: "noFace"; from: PartId; to: PartId };

/** Puts a visible range into words a sentence can be built from. */
export function describe(range: { from: number; to: number } | null, heightCm: number): Seen {
  if (!range) return { kind: "none" };
  const share = (cm: number) => cm / heightCm;
  const lo = share(range.from), hi = share(range.to);
  // the lowest part fully in view, and the highest
  const down = PARTS.find(([, f]) => f >= lo - 1e-9);
  const up = [...PARTS].reverse().find(([, f]) => f <= hi + 1e-9);
  if (!down || !up || down[1] > up[1]) return { kind: "none" };
  if (down[0] === "feet" && up[0] === "head") return { kind: "whole" };
  if (hi < EYE) return { kind: "noFace", from: up[0], to: down[0] };
  if (down[1] >= EYE) return { kind: "top" };
  return { kind: "span", from: up[0], to: down[0] };
}

/** Where each person stands, in m: the one in front of the mirror at its centre, the others a step back on either side. */
export function standings(spec: Spec, count: number, active: number, distance: number): { x: number; z: number }[] {
  const xs = centres(spec);
  const cx = xs[Math.floor((xs.length - 1) / 2)] / 100;
  // nobody stands inside a side wall: half a shoulder width clear of it
  const reach = Math.max(0, spec.ww / 200 - 0.3);
  const inside = (x: number) => Math.max(-reach, Math.min(reach, x));
  let side = 0;
  return Array.from({ length: count }, (_, i) => {
    if (i === active) return { x: inside(cx), z: distance };
    side++;
    const dir = side % 2 === 1 ? 1 : -1;
    return { x: inside(cx + dir * 0.75), z: distance + 0.45 };
  });
}

type V3 = [number, number, number];

/**
 * The eye view: the camera at the person's eyes, a little in front of the
 * face, looking at the glass. Straight ahead when the eyes are level with the
 * glass, otherwise at the nearest part of it.
 */
export function eyeShot(spec: Spec, heightCm: number, at: { x: number; z: number }): { position: V3; target: V3 } {
  const eye = (EYE * heightCm) / 100;
  const { bottom, top } = glassLine(spec);
  const inset = 0.15 * (top.y - bottom.y);
  const y = Math.max(bottom.y + inset, Math.min(top.y - inset, eye));
  const t = (y - bottom.y) / (top.y - bottom.y);
  const z = bottom.z + t * (top.z - bottom.z);
  return { position: [at.x, eye, at.z - 0.08], target: [at.x, y, z] };
}

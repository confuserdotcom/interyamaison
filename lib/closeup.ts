/**
 * The finish close-up: where the camera goes to show the frame, the glass
 * edge and the bevel up close. A three-quarter view of the mirror's top
 * corner, from the side, a little above it. Pure, so it is tested; the
 * camera move lives in components/studio/CameraRig.tsx.
 */

import { FRAME_DEPTH, type MirrorSpec, glassDepth, outerOutline, placement, spots } from "./mirror";
import { type WallSize, roomBox } from "./rooms";

export type V3 = [number, number, number];

export type Shot = {
  /** camera position, m */
  position: V3;
  /** what the camera looks at: a point on the glass just inside the corner */
  target: V3;
  /** the corner itself, on the front of the frame */
  corner: V3;
  /** 1: the right corner of the rightmost mirror; -1: the left corner of the leftmost one */
  side: 1 | -1;
  /** where the reference vase stands, so the glass has the same thing to reflect whatever the tint */
  vase: V3;
};

/** vertical field of view, degrees, on a landscape view: about a 35 mm lens, as a photographer shoots a room */
export const FOV = 40;
/** degrees: the least a view shows across; a tall phone screen widens the lens up to `MAX_FOV` to keep it */
const MIN_ACROSS = 32, MAX_FOV = 62;

/** The room camera's vertical field of view for a view `aspect` wide over high, in degrees. */
export function lensFov(aspect: number): number {
  const across = Math.tan((MIN_ACROSS * Math.PI) / 360) / Math.max(0.2, aspect);
  const need = (2 * Math.atan(across) * 180) / Math.PI;
  return Math.min(MAX_FOV, Math.max(FOV, need));
}
/** degrees round from straight on, best first: a row against both side walls leaves less room,
 *  and a narrow wall may only leave room to look almost straight on */
const AZIMUTHS = [50, 35, 20, 8].map((d) => (d * Math.PI) / 180);
const ELEVATION = (12 * Math.PI) / 180;
/** m, how far in from the corner the camera aims */
const INSET = 0.05;
/** m, the least the view must show either side of the target, even on a tall phone screen */
const HALF_WIDTH = 0.2;
/** m, nearest the camera comes */
const NEAR = 0.55;
/** m, from the glass to the vase, along the reflected line of sight */
const VASE_DIST = 0.95;
/** m, kept clear of the room's walls, floor and ceiling */
export const CLEAR = 0.15;

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3) => scale(a, 1 / Math.hypot(...a));

type Spec = Pick<MirrorSpec, "shape" | "width" | "height" | "x" | "qty" | "mount" | "y" | "frame" | "custom"> & Partial<Pick<MirrorSpec, "arr" | "gap" | "ww" | "wh" | "room" | "fo" | "pm">>;

/** Turns a direction in the mirror's own frame (it may lean) into the room's. */
function tilt(spec: Spec, [x, y, z]: V3): V3 {
  const { lean } = placement(spec);
  const c = Math.cos(lean), s = Math.sin(lean);
  return [x, y * c - z * s, y * s + z * c];
}

/** A point in the mirror's own frame (origin at its centre, on its back) in the room's. */
function toRoom(spec: Spec, cx: number, [x, y, z]: V3, dy = 0): V3 {
  const { base, z: off } = placement(spec);
  const r = tilt(spec, [x, spec.height / 200 + y, z]);
  return [cx + r[0], base + dy + r[1], off + r[2]];
}

function attempt(spec: Spec, side: 1 | -1, aspect: number, up: 1 | -1, az: number) {
  // the mirror furthest out on the chosen side, the highest of those in a set
  const at = spots(spec);
  const far = at.reduce((a, b) => (side * b.x > side * a.x || (b.x === a.x && b.dy > a.dy) ? b : a));
  const cx = far.x / 100, dy = far.dy / 100;
  // the outside of the piece: the panel when the frame has its own outline (CON-71)
  const o = outerOutline(spec);
  // the corner: the point furthest out towards the top and the chosen side
  let best = o[0];
  for (const p of o) if (side * p[0] + 0.8 * p[1] > side * best[0] + 0.8 * best[1]) best = p;
  const framed = spec.frame !== "none";
  const front = framed ? FRAME_DEPTH : glassDepth(false);
  const k = INSET / Math.SQRT2;
  const target = toRoom(spec, cx, [best[0] - side * k, best[1] - k, glassDepth(framed)], dy);
  const corner = toRoom(spec, cx, [best[0], best[1], front], dy);
  const half = Math.tan(((lensFov(aspect) / 2) * Math.PI) / 180);
  const dist = Math.max(NEAR, HALF_WIDTH / (half * Math.min(1, aspect)));
  const e = up * ELEVATION;
  const dir = tilt(spec, [side * Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)]);
  const position = add(target, scale(dir, dist));
  // the glass shows what is opposite the line of sight: the vase stands there
  const look = unit(sub(target, position));
  const n = tilt(spec, [0, 0, 1]);
  const bounce = sub(look, scale(n, 2 * dot(look, n)));
  const vase = add(target, scale(bounce, VASE_DIST));
  return { position, target, corner, side, vase };
}

/** Is a point inside the room, clear of its surfaces? */
export function inRoom([x, y, z]: V3, clear = CLEAR, wall?: Partial<WallSize>) {
  const r = roomBox(wall);
  const w = r.width / 200, h = r.height / 100, d = r.depth / 100;
  return Math.abs(x) <= w - clear && y >= clear && y <= h - clear && z >= clear && z <= d - clear;
}

/**
 * The close-up for a mirror. `aspect` is the view's width over its height:
 * on a narrow screen the camera stands further back so the corner still fits.
 */
export function closeup(spec: Spec, aspect: number): Shot {
  let shot = attempt(spec, 1, aspect, 1, AZIMUTHS[0]);
  search: for (const az of AZIMUTHS)
    for (const up of [1, -1] as const)
      for (const side of [1, -1] as const) {
        const s = attempt(spec, side, aspect, up, az);
        if (inRoom(s.position, CLEAR, spec)) { shot = s; break search; }
      }
  return { ...shot, position: clampToRoom(shot.position, spec, CLEAR), vase: clampToRoom(shot.vase, spec) };
}

function clampToRoom([x, y, z]: V3, wall?: Partial<WallSize>, clear = 0.3): V3 {
  const r = roomBox(wall);
  const w = r.width / 200 - clear, d = r.depth / 100 - clear;
  return [Math.max(-w, Math.min(w, x)), Math.max(0.2, Math.min(r.height / 100 - clear, y)), Math.max(0.4, Math.min(d, z))];
}

/** Smooth start and stop over 0..1. */
export const ease = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
};

/** s, how long the camera takes to fly in or out */
export const FLY = 0.9;

/**
 * A flight's clock after one more frame. It runs on real time, so a slow computer or phone lands
 * in about FLY too, in fewer, bigger steps (CON-281: at 0.05 s a frame, a computer that draws a
 * frame a second took 18 s to fly). The view is drawn on demand, so the first frame's dt counts
 * the whole pause before it: that one moves the flight by a 60th of a second at most, and no
 * frame jumps more than a quarter of the way.
 */
export const flyStep = (t: number, dt: number) => t + Math.min(dt, t === 0 ? 1 / 60 : FLY / 4);

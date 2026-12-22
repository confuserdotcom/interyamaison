/**
 * The room camera's ready-made views: straight on, three-quarter from either side, back to
 * where it started, and "fit" (the piece filling the view). Pure, so it is tested; the move
 * itself lives in components/studio/CameraRig.tsx. Every pose keeps inside the orbit's limits,
 * so the visitor can turn from it without a jump.
 */

import { type V3, CLEAR, inRoom, lensFov } from "./closeup";
import { type RoomId, type WallSize, roomBox } from "./rooms";
import type { Box } from "./placement";

export const cameraViews = ["front", "left", "right", "fit", "reset"] as const;
export type CameraView = (typeof cameraViews)[number];
export type Pose = { position: V3; target: V3 };

/**
 * the orbit's limits, as set on the room's controls: someone standing in the room, from the
 * doorway to an arm's length off the wall, never looking down on it from above
 */
export const ORBIT = { minDistance: 1.6, maxDistance: 5.2, minAzimuth: -0.95, maxAzimuth: 0.95, minPolar: 1.32, maxPolar: 1.62 } as const;
/** m: the furthest a ready-made view stands; past it, only the visitor's own zoom goes, and the lens widens */
export const STAND_MAX = 4.6;
/**
 * The room ends 5.4 m from the wall, so stepping back alone never shows all of it (CON-302). Past
 * STAND_MAX the lens opens up as well, little by little, up to this much wider at the far end: the
 * whole wall with its floor and ceiling, as a photographer changes to a wide lens in a small room.
 */
export const WIDEST = 1.6;

/** how much wider than usual the lens is for a view this far (m) from what it looks at: 1 up to STAND_MAX, WIDEST at the end */
export function widen(distance: number): number {
  const k = Math.min(1, Math.max(0, (distance - STAND_MAX) / (ORBIT.maxDistance - STAND_MAX)));
  return 1 + (WIDEST - 1) * k;
}

/** where the studio opens: standing at the back of the room, eyes at 1.6 m, a little to the right */
export const HOME: Pose = { position: [0.94, 1.6, 4.19], target: [0, 1.35, 0] };

/**
 * Where the studio opens on a piece. On the wall, or on a piece of furniture: HOME. A piece that
 * stands on the floor (`floor`, its box in cm) is low, and often to one side of the furniture: the
 * same view slides halfway towards it and looks a little lower, so it shows whole, foot included,
 * above the controls (CON-287). It slides less where a wall is in the way.
 */
export function openingPose(floor: Box | null, wall?: Partial<WallSize>): Pose {
  if (!floor) return HOME;
  for (let k = 0.5; k > 0; k -= 0.05) {
    const dx = (floor.x / 100) * k;
    const position: V3 = [HOME.position[0] + dx, HOME.position[1], HOME.position[2]];
    if (inRoom(position, CLEAR, wall)) return { position, target: [HOME.target[0] + dx, FLOOR_LOOK, 0] };
  }
  return { position: HOME.position, target: [HOME.target[0], FLOOR_LOOK, 0] };
}
/** m: how high the opening view looks for a piece on the floor, against 1.35 for one on the wall */
const FLOOR_LOOK = 1;

/** m: how far the camera keeps from the side walls of a room: in the office a tall bookcase stands against one and a floor lamp by the other */
export const sideClear = (room?: RoomId) => (room === "office" ? 0.75 : CLEAR);

/**
 * Where the camera may stand, given where the orbit put it. Too far to one side it slides round
 * along the wall, as far from what it looks at as before: stopped dead there, it would step
 * closer, and the visitor would lose the zoom by turning (CON-302). Then, whatever the room's
 * size, it is held inside the walls.
 */
export function keepInside([x, y, z]: V3, target: V3, wall: Partial<WallSize>, side = CLEAR): V3 {
  const r = roomBox(wall), W = r.width / 100, H = r.height / 100, D = r.depth / 100;
  const reach = Math.max(0, W / 2 - side);
  const cx = Math.max(-reach, Math.min(reach, x));
  let cz = z;
  if (cx !== x) {
    const round = Math.hypot(x - target[0], z - target[2]), dx = cx - target[0];
    cz = target[2] + Math.sqrt(Math.max(0, round * round - dx * dx));
  }
  return [cx, Math.max(0.3, Math.min(H - 0.1, y)), Math.max(0.3, Math.min(D - CLEAR, cz))];
}

/**
 * Framing for a view whose bottom `covered` px sit under controls (the phone studio's light,
 * measures and "see them in the room" chips). The picture moves up and steps back a little, so
 * what was at its bottom edge (the console or vanity under the mirror) ends at the top of the
 * controls, and only half the covered height is given up at the top, where there is empty wall.
 * `zoom` widens the lens (its half-angle's tangent times zoom), `shift` moves the picture up, in
 * px (camera.setViewOffset's y). Never more than half the view counts as covered. (CON-63)
 */
export function frameAbove(height: number, covered: number): { zoom: number; shift: number } {
  const c = Math.min(height / 2, covered);
  if (!(c > 0) || !(height > 0)) return { zoom: 1, shift: 0 };
  const top = c / 2;
  const zoom = (height - top) / (height - c);
  return { zoom, shift: height / 2 + (top - height / 2) / zoom };
}

/** a pose from where it looks, how far, how far round (azimuth) and how high (polar), in radians */
function around(target: V3, distance: number, azimuth: number, polar: number): Pose {
  const d = Math.min(STAND_MAX, Math.max(ORBIT.minDistance, distance));
  const az = Math.min(ORBIT.maxAzimuth, Math.max(ORBIT.minAzimuth, azimuth));
  const po = Math.min(ORBIT.maxPolar, Math.max(ORBIT.minPolar, polar));
  const s = Math.sin(po);
  return { position: [target[0] + d * s * Math.sin(az), target[1] + d * Math.cos(po), target[2] + d * s * Math.cos(az)], target };
}

/**
 * The pose for a view. `box` is what is on the wall (cm: x centre, y bottom), `aspect` the
 * view's width over its height. A pose that would leave the room steps closer until it fits.
 * `home` is where this studio opened (openingPose); `side`: m kept from the side walls (sideClear).
 */
export function cameraPose(view: CameraView, box: Box | null, aspect: number, wall?: Partial<WallSize>, home: Pose = HOME, side = CLEAR): Pose {
  if (view === "reset") return home;
  const at: V3 = box ? [box.x / 100, (box.y + box.h / 2) / 100, 0] : HOME.target;
  // far enough back that the piece (or a 2.4 m stretch of wall) fills about two thirds of the view
  const half = Math.tan((lensFov(aspect) * Math.PI) / 360);
  const w = box ? box.w / 100 : 2.4, h = box ? box.h / 100 : 1.6;
  const fill = view === "fit" ? 1.5 : 2.4;
  let distance = (Math.max(h, w / Math.max(0.3, aspect)) * fill) / (2 * half);
  if (view !== "fit") distance = Math.max(distance, 3.2);
  const azimuth = view === "left" ? -0.6 : view === "right" ? 0.6 : 0;
  const target: V3 = view === "fit" ? at : [at[0] * 0.5, Math.min(1.6, Math.max(1.1, at[1])), 0];
  let pose = around(target, distance, azimuth, Math.PI / 2 - 0.04);
  const reach = roomBox(wall).width / 200 - side;
  for (let i = 0; i < 20 && !(inRoom(pose.position, CLEAR, wall) && Math.abs(pose.position[0]) <= reach); i++) {
    distance *= 0.92;
    pose = around(target, distance, azimuth, Math.PI / 2 - 0.04);
  }
  return pose;
}

/**
 * How fast the room turns under the hand (OrbitControls' `rotateSpeed`, which counts a full circle
 * per view height). Left alone, a phone's low view ran through the whole turn in 60 px and then hit
 * a dead stop. Here a slide over a little under half the view's width goes from the middle to the
 * limit (`turn`, in radians), on any screen (CON-421).
 */
export function turnSpeed(width: number, height: number, turn: number): number {
  if (!(width > 0) || !(height > 0)) return 1;
  return (turn * height) / (2 * Math.PI * TURN_SPAN * Math.min(width, 1200));
}
/** the share of the view's width a hand slides to turn from the middle to the limit */
const TURN_SPAN = 0.45;

/**
 * The share of the way still to go that the view covers in a frame of `dt` seconds. OrbitControls
 * takes a fixed share per frame, so the slower the phone, the further the room trailed behind the
 * finger; this one takes the same time (about a tenth of a second) at any frame rate (CON-421).
 */
export const follow = (dt: number) => 1 - Math.exp(-12 * Math.min(Math.max(dt, 0), 0.05));

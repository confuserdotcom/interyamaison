/**
 * What stands in the far wall (behind the camera), the wall the mirror shows: the window, and
 * the hall's front door. In metres: x across the wall, 0 at its centre, y up from the floor.
 * Pure, so it is tested: a door drawn over the window is the first thing a mirror gives away
 * (CON-461). The window's usual place is also where the room sets' light was baked from
 * (scripts/rooms/layouts): the door makes room for the window, never the other way round.
 */

export type WindowKind = "single" | "wide" | "small";
export type FarWindow = { at: [number, number]; size: [number, number]; bars: number };

const WINDOWS: Record<WindowKind, FarWindow> = {
  single: { at: [-1.1, 1.65], size: [1.5, 1.7], bars: 2 },
  wide: { at: [0, 1.5], size: [4.4, 2.2], bars: 4 },
  small: { at: [1.6, 2.05], size: [0.9, 0.7], bars: 1 },
};

/** the window's wooden frame, round the opening */
export const WINDOW_FRAME = 0.07;
/** how far the sill runs past the frame, each side */
export const SILL_OVER = 0.05;
/** between the frame and a shutter or screen folded back beside it (riad.tsx, japandi.tsx) */
export const SHUTTER_GAP = 0.02;
/** one shutter's width: half the opening it covers */
export const shutterWidth = (windowWidth: number) => Math.min(windowWidth / 2, 0.8);

/** The window in a W x H wall: it shrinks to a narrow wall and stays under the ceiling. */
export function windowAt(kind: WindowKind, W: number, H: number): FarWindow {
  const w0 = WINDOWS[kind];
  const size: [number, number] = [Math.min(w0.size[0], W - 0.6), Math.min(w0.size[1], H - 0.9)];
  const x = Math.max(-W / 2 + 0.3 + size[0] / 2, Math.min(W / 2 - 0.3 - size[0] / 2, w0.at[0]));
  const y = Math.min(w0.at[1], H - 0.2 - size[1] / 2);
  return { at: [x, y], size, bars: size[0] < 1 ? 1 : w0.bars };
}

/** the front door: its leaf, and the casing round it */
export const DOOR = { w: 0.95, h: 2.1, casing: 0.08 } as const;
/** where the door likes to stand: at the end of the hall's runner */
const DOOR_X = 0.3;
/** bare wall kept between the door's casing and what is beside it */
const CLEAR = 0.05;

/**
 * The centre of the front door: at the end of the runner, or further left when the window (with
 * its shutters, in a style that has them) needs the place. Null when the wall is too narrow or
 * too low for both: the window stays, the door is left out.
 */
export function doorAt(win: FarWindow, W: number, H: number, shutters: boolean): number | null {
  const beside = WINDOW_FRAME + (shutters ? SHUTTER_GAP + shutterWidth(win.size[0]) : SILL_OVER);
  const half = DOOR.w / 2 + DOOR.casing;
  const x = Math.min(DOOR_X, win.at[0] - win.size[0] / 2 - beside - CLEAR - half);
  // under the cornice, and clear of the side wall
  if (DOOR.h + DOOR.casing > H - 0.1 || x - half < -W / 2 + CLEAR) return null;
  return x;
}

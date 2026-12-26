import { describe, expect, it } from "vitest";
import { DOOR, SHUTTER_GAP, SILL_OVER, WINDOW_FRAME, doorAt, shutterWidth, windowAt } from "./farWall";
import { ROOM_SIZE, WALL_LIMITS } from "./rooms";

const W0 = ROOM_SIZE.width / 100, H0 = ROOM_SIZE.height / 100;
const half = DOOR.w / 2 + DOOR.casing;

describe("the hall's far wall", () => {
  it("keeps the window where the room sets were baked with it", () => {
    expect(windowAt("small", W0, H0)).toEqual({ at: [1.6, 2.05], size: [0.9, 0.7], bars: 1 });
  });

  it("has a door at the usual size, at the end of the runner in the plain hall", () => {
    expect(doorAt(windowAt("small", W0, H0), W0, H0, false)).toBe(0.3);
    expect(doorAt(windowAt("small", W0, H0), W0, H0, true)).not.toBeNull();
  });

  // every wall a buyer can type
  it.each([false, true])("never puts the door over the window or through a wall (shutters: %s)", (shutters) => {
    let doors = 0;
    for (let ww = WALL_LIMITS.width[0]; ww <= WALL_LIMITS.width[1]; ww += WALL_LIMITS.step) {
      for (let wh = WALL_LIMITS.height[0]; wh <= WALL_LIMITS.height[1]; wh += WALL_LIMITS.step) {
        const W = ww / 100, H = wh / 100, win = windowAt("small", W, H);
        const x = doorAt(win, W, H, shutters);
        if (x === null) continue;
        doors++;
        const beside = WINDOW_FRAME + (shutters ? SHUTTER_GAP + shutterWidth(win.size[0]) : SILL_OVER);
        expect(x + half, `${ww} x ${wh}: clear of the window`).toBeLessThan(win.at[0] - win.size[0] / 2 - beside);
        expect(x - half, `${ww} x ${wh}: inside the side wall`).toBeGreaterThan(-W / 2);
        expect(DOOR.h + DOOR.casing, `${ww} x ${wh}: under the ceiling`).toBeLessThan(H);
      }
    }
    expect(doors).toBeGreaterThan(1000);
  });

  it("leaves the door out of a wall too narrow or too low for both", () => {
    expect(doorAt(windowAt("small", 1.5, H0), 1.5, H0, false)).toBeNull();
    expect(doorAt(windowAt("small", W0, 2), W0, 2, false)).toBeNull();
  });
});

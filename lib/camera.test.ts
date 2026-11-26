import { describe, expect, it } from "vitest";
import { HOME, ORBIT, cameraPose, cameraViews } from "./camera";
import { inRoom } from "./closeup";

const dist = (p: { position: number[]; target: number[] }) => Math.hypot(...p.position.map((v, i) => v - p.target[i]));
const print = { x: 120, y: 110, w: 60, h: 80 };

describe("cameraPose", () => {
  it("reset goes back to where the studio opens", () => {
    expect(cameraPose("reset", print, 1.6)).toEqual(HOME);
  });
  it("every view stays in the room and inside the orbit's distance", () => {
    for (const v of cameraViews)
      for (const aspect of [0.5, 1, 1.8])
        for (const box of [print, null, { x: -250, y: 0, w: 100, h: 280 }]) {
          const p = cameraPose(v, box, aspect);
          expect(inRoom(p.position, 0.1)).toBe(true);
          expect(dist(p)).toBeGreaterThanOrEqual(ORBIT.minDistance - 1e-9);
          expect(dist(p)).toBeLessThanOrEqual(ORBIT.maxDistance + 1e-9);
        }
  });
  it("front looks straight at the wall; left and right come round from either side", () => {
    const f = cameraPose("front", print, 1.6), l = cameraPose("left", print, 1.6), r = cameraPose("right", print, 1.6);
    expect(f.position[0]).toBeCloseTo(f.target[0]);
    expect(l.position[0]).toBeLessThan(l.target[0]);
    expect(r.position[0]).toBeGreaterThan(r.target[0]);
  });
  it("fit aims at the middle of the piece and comes closer than the room view", () => {
    const p = cameraPose("fit", print, 1.6);
    expect(p.target).toEqual([1.2, 1.5, 0]);
    expect(dist(p)).toBeLessThan(dist(cameraPose("front", print, 1.6)));
  });
});

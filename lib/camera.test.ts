import { describe, expect, it } from "vitest";
import { HOME, ORBIT, STAND_MAX, WIDEST, keepInside, sideClear, widen, cameraPose, cameraViews, follow, frameAbove, openingPose, turnSpeed } from "./camera";
import { inRoom } from "./closeup";

const dist = (p: { position: number[]; target: number[] }) => Math.hypot(...p.position.map((v, i) => v - p.target[i]));
const print = { x: 120, y: 110, w: 60, h: 80 };

describe("openingPose", () => {
  const vague = { x: 103, y: 0, w: 70, h: 170 };
  it("is the room view for a piece on the wall", () => {
    expect(openingPose(null)).toBe(HOME);
  });
  it("slides towards a mirror on the floor and looks lower, from the same side, inside the orbit (CON-287)", () => {
    for (const x of [103, -103, 250, 0]) {
      const p = openingPose({ ...vague, x });
      expect(Math.sign(p.target[0])).toBe(Math.sign(x));
      expect(Math.abs(p.target[0])).toBeLessThanOrEqual(Math.abs(x) / 200 + 1e-9);
      expect(p.target[1]).toBeLessThan(HOME.target[1]);
      expect(p.position[0] - p.target[0]).toBeCloseTo(HOME.position[0] - HOME.target[0]);
      const polar = Math.acos((p.position[1] - p.target[1]) / dist(p));
      expect(polar).toBeGreaterThan(ORBIT.minPolar);
      expect(polar).toBeLessThan(ORBIT.maxPolar);
      expect(dist(p)).toBeLessThanOrEqual(STAND_MAX);
      expect(inRoom(p.position)).toBe(true);
    }
  });
  it("stays in a narrow room, and \"reset\" goes back to it", () => {
    const p = openingPose({ ...vague, x: 90 }, { ww: 240 });
    expect(inRoom(p.position, 0.1, { ww: 240 })).toBe(true);
    expect(cameraPose("reset", vague, 1.6, undefined, p)).toBe(p);
  });
});

describe("widen: the lens at the far end of the zoom (CON-302)", () => {
  it("is the usual lens wherever a ready-made view stands, and opens steadily past it", () => {
    expect(widen(dist(HOME))).toBe(1);
    expect(widen(STAND_MAX)).toBe(1);
    expect(widen(ORBIT.maxDistance)).toBeCloseTo(WIDEST);
    let last = 1;
    for (let d = STAND_MAX; d <= ORBIT.maxDistance; d += 0.05) { expect(widen(d)).toBeGreaterThanOrEqual(last); last = widen(d); }
  });
});

describe("keepInside", () => {
  const far = ORBIT.maxDistance, target: [number, number, number] = [0, 1.35, 0];
  const at = (az: number): [number, number, number] => [far * Math.sin(az), 1.6, far * Math.cos(az)];
  it("leaves the camera alone where there is room", () => {
    expect(keepInside(at(0.3), target, {})).toEqual(at(0.3));
  });
  it("slides along a side wall without coming closer, so turning keeps the zoom (CON-302)", () => {
    for (const az of [0.6, -0.6, 0.66, -0.66]) {
      const p = keepInside(at(az), target, {});
      expect(inRoom(p, 0.15 - 1e-9)).toBe(true);
      expect(Math.hypot(p[0], p[2])).toBeCloseTo(far);
      expect(Math.sign(p[0])).toBe(Math.sign(az));
    }
  });
  it("stays clear of the office bookcase and lamp, from the orbit and from the ready-made views", () => {
    const side = sideClear("office");
    expect(keepInside(at(0.6), target, {}, side)[0]).toBeCloseTo(3 - side);
    expect(keepInside(at(-0.6), target, {}, side)[0]).toBeCloseTo(side - 3);
    for (const x of [0, 120, 220]) expect(cameraPose("right", { ...print, x, w: 140, h: 170 }, 0.8, undefined, HOME, side).position[0]).toBeLessThanOrEqual(3 - side);
  });
  it("stays inside a small room", () => {
    expect(inRoom(keepInside([4, 3, 9], target, { ww: 240, wh: 240 }), 0.09, { ww: 240, wh: 240 })).toBe(true);
  });
});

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
          expect(dist(p)).toBeLessThanOrEqual(STAND_MAX + 1e-9);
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

describe("frameAbove (CON-63)", () => {
  // where a row of the full picture (px from the top) lands once framed
  const land = (h: number, f: { zoom: number; shift: number }, row: number) => h / 2 + (row - h / 2) / f.zoom - f.shift;

  it("changes nothing when nothing covers the view", () => {
    expect(frameAbove(700, 0)).toEqual({ zoom: 1, shift: 0 });
    expect(frameAbove(700, -20)).toEqual({ zoom: 1, shift: 0 });
  });
  it("brings the bottom of the picture up to the top of the controls", () => {
    const f = frameAbove(700, 200);
    expect(land(700, f, 700)).toBeCloseTo(500);
  });
  it("gives up only half the covered height of the picture's top (empty wall)", () => {
    const f = frameAbove(700, 200);
    expect(land(700, f, 100)).toBeCloseTo(0);
  });
  it("zooms out only a little, and never for more than half the view", () => {
    expect(frameAbove(700, 200).zoom).toBeLessThan(1.25);
    expect(frameAbove(700, 600)).toEqual(frameAbove(700, 350));
  });
});

describe("turnSpeed and follow: the room under the hand (CON-421)", () => {
  /** radians turned by a slide of `px`, as OrbitControls works it out */
  const turned = (px: number, w: number, h: number) => (2 * Math.PI * px * turnSpeed(w, h, ORBIT.maxAzimuth)) / h;
  it("turns from the middle to the limit in a little under half the view, on a phone and on a computer", () => {
    for (const [w, h] of [[390, 386], [390, 590], [980, 900]]) expect(turned(w * 0.45, w, h)).toBeCloseTo(ORBIT.maxAzimuth);
    // the old speed was spent in about 60 px
    expect(turned(60, 390, 386)).toBeLessThan(ORBIT.maxAzimuth / 2);
  });
  it("asks for no longer a slide on a very wide screen, and survives a view with no size yet", () => {
    expect(turned(540, 2400, 1300)).toBeCloseTo(ORBIT.maxAzimuth);
    expect(turnSpeed(0, 0, 0.95)).toBe(1);
  });
  it("catches up in the same time whatever the frame rate", () => {
    const left = (fps: number) => (1 - follow(1 / fps)) ** (fps / 10);
    expect(left(60)).toBeCloseTo(left(30));
    expect(left(60)).toBeLessThan(0.35);
    // after a rest the first frame is late: it must not jump
    expect(follow(5)).toBeLessThan(0.5);
  });
});

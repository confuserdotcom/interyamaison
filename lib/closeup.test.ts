import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FLY, type V3, closeup, ease, flyStep, inRoom, lensFov } from "./closeup";
import { DEFAULT_SPEC, type MirrorSpec, normalize, slideRange } from "./mirror";
import { makeShape, parseSvg } from "./customOutline";
import { shapeIds } from "./site";

/** Where a point lands on screen, -1..1 each way, from a camera at the shot. */
function project(position: V3, target: V3, aspect: number, p: V3) {
  const cam = new THREE.PerspectiveCamera(lensFov(aspect), aspect, 0.05, 30);
  cam.position.set(...position);
  cam.lookAt(...target);
  cam.updateMatrixWorld();
  return new THREE.Vector3(...p).project(cam);
}

/**
 * Every miss of one case, in plain words: the same checks as one expect() each, done in plain code
 * so 1,500 cases stay well under a second on a busy computer (CON-345, as CON-315 did for the mirror).
 */
function framingMisses(name: string, spec: MirrorSpec, aspect: number): string[] {
  const miss: string[] = [];
  const s = closeup(spec, aspect);
  if (!inRoom(s.position, undefined, spec)) miss.push(`${name}: the camera is outside the room`);
  // in front of the glass, never inside the wall or the mirror
  const gap = s.position[2] - s.target[2];
  if (!(gap > 0.25)) miss.push(`${name}: only ${gap.toFixed(3)} m in front of the glass`);
  for (const [what, p] of [["corner", s.corner], ["target", s.target]] as const) {
    const v = project(s.position, s.target, aspect, p);
    if (!(Math.abs(v.x) < 0.85) || !(Math.abs(v.y) < 0.85)) miss.push(`${name}: the ${what} is at ${v.x.toFixed(2)}, ${v.y.toFixed(2)} on screen`);
    if (!(v.z < 1)) miss.push(`${name}: the ${what} is behind the camera`);
  }
  return miss;
}

const cases: { name: string; spec: MirrorSpec }[] = [];
// today's wall, then a narrow 150 x 220 one and a wide 800 x 400 one
for (const [ww, wh] of [[600, 300], [150, 220], [800, 400]])
for (const shape of shapeIds)
  for (const [width, height] of [[30, 30], [80, 160], [140, 200], [140, 60]])
    for (const mount of ["wall", "floor"] as const)
      for (const frame of ["brass", "none"] as const) {
        const base = normalize({ ...DEFAULT_SPEC, shape, width, height, mount, frame, y: 300, ww, wh });
        // the mirror pushed hard against each side wall, and three in a row
        for (const [x, qty] of [[0, 1], [999, 1], [-999, 1], [0, 3]] as const) {
          const spec = normalize({ ...base, qty, x: 0 });
          cases.push({ name: `wall ${ww}x${wh} ${shape} ${width}x${height} ${mount} ${frame} x${x} q${qty}`, spec: normalize({ ...spec, x: Math.sign(x) * slideRange(spec) }) });
        }
      }

// a design of the visitor's own, with a pointed bottom and two lobes at the top
{
  const made = makeShape(parseSvg(`<svg><path d="M100 180 C 40 130 0 100 0 60 C 0 25 25 0 55 0 C 75 0 92 12 100 30 C 108 12 125 0 145 0 C 175 0 200 25 200 60 C 200 100 160 130 100 180 Z"/></svg>`), 80, { width: [30, 140], height: [30, 200] });
  if (made.ok)
    for (const mount of ["wall", "floor"] as const)
      cases.push({ name: `custom heart ${mount}`, spec: normalize({ ...DEFAULT_SPEC, shape: "custom", custom: made.shape, width: made.width, mount }) });
}

describe("closeup", () => {
  // one test per screen and wall, so a failure names both; every miss is listed with its case
  const walls = [...new Set(cases.map((c) => c.name.split(" ")[1]))];
  for (const aspect of [1440 / 900, 390 / 470])
    for (const wall of walls)
      it(`frames the corner, from inside the room, for every shape, size and spot (aspect ${aspect.toFixed(2)}, ${wall === "heart" ? "a design of the visitor's own" : `wall ${wall}`})`, () => {
        const misses = cases.filter((c) => c.name.split(" ")[1] === wall).flatMap(({ name, spec }) => framingMisses(name, spec, aspect));
        expect(misses).toEqual([]);
      });

  it("looks from the side, not straight on", () => {
    const s = closeup(DEFAULT_SPEC, 1.6);
    const [dx, , dz] = s.position.map((v, i) => v - s.target[i]);
    expect(Math.abs(Math.atan2(dx, dz))).toBeGreaterThan(0.6);
  });

  it("swaps to the other side when the side wall is in the way", () => {
    const spec = normalize({ ...DEFAULT_SPEC, width: 140, x: 999 });
    expect(closeup(spec, 1.6).side).toBe(-1);
    expect(closeup(normalize({ ...DEFAULT_SPEC, x: 0 }), 1.6).side).toBe(1);
  });

  it("stands further back on a narrow screen", () => {
    const d = (a: number) => {
      const s = closeup(DEFAULT_SPEC, a);
      return Math.hypot(...s.position.map((v, i) => v - s.target[i]));
    };
    expect(d(0.6)).toBeGreaterThan(d(1.6));
  });

  it("puts the vase where the glass reflects it, out of the camera's own view", () => {
    for (const { name, spec } of cases.filter((_, i) => i % 7 === 0)) {
      const s = closeup(spec, 1.6);
      expect(inRoom(s.vase, 0.2, spec), name).toBe(true);
      const v = project(s.position, s.target, 1.6, s.vase);
      const seen = Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1;
      expect(seen, name).toBe(false);
    }
  });

  it("flies on real time, so a slow computer lands on time too (CON-281)", () => {
    // one frame a second: down in five frames, not eighteen
    let t = 0, frames = 0;
    while (t < FLY) { t = flyStep(t, 1); frames++; }
    expect(frames).toBeLessThanOrEqual(5);
    // the first frame after a pause barely moves, whatever its dt
    expect(flyStep(0, 30)).toBeCloseTo(1 / 60);
    // at 60 frames a second, every step is the frame's own time
    expect(flyStep(0.1, 1 / 60)).toBeCloseTo(0.1 + 1 / 60);
  });

  it("eases from rest to rest", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(-1)).toBe(0);
    expect(ease(0.1)).toBeLessThan(0.1);
    expect(FLY).toBeGreaterThan(0.5);
  });
});

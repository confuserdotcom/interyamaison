import { describe, expect, it } from "vitest";
import { FrameRate } from "./frameRate";

/** draws `seconds` of pictures at `fps(step)`; in a burst of `burst` s then a pause when given */
function run(start: number, fps: (step: number) => number, seconds: number, burst = Infinity, pause = 0) {
  const rate = new FrameRate(2);
  let step = start, now = 0, since = 0;
  const steps = [step];
  for (let drawn = 0; drawn < seconds * 1000;) {
    const dt = 1000 / fps(step);
    now += dt; drawn += dt; since += dt;
    if (since > burst * 1000) { now += pause; since = 0; }
    const next = rate.frame(now, step);
    if (next !== step) steps.push((step = next));
  }
  return steps;
}

describe("the quality step follows the frame rate (CON-261)", () => {
  it("a device that always draws fast goes up and stays there, however long it moves", () => {
    expect(run(2, () => 60, 120)).toEqual([2]);
    expect(run(0, () => 60, 120)).toEqual([0, 1, 2]);
    expect(run(1, () => 120, 120)).toEqual([1, 2]);
  });

  it("pauses between movements are not slow frames: the view draws only when something changes", () => {
    expect(run(2, () => 60, 60, 0.2, 3000)).toEqual([2]);
    expect(run(2, () => 60, 60, 0.9, 700)).toEqual([2]);
  });

  it("a device that cannot hold a step goes down one, not to the bottom", () => {
    expect(run(2, (s) => (s === 2 ? 25 : 50), 120)).toEqual([2, 1]);
    expect(run(2, () => 20, 120)).toEqual([2, 1, 0]);
  });

  it("a step that failed twice is not tried again: no flicker between two looks", () => {
    expect(run(1, (s) => (s === 2 ? 25 : 60), 300)).toEqual([1, 2, 1, 2, 1]);
  });

  it("a device that crawls goes down in under a second and a half, not after two and a half (12 frames a second)", () => {
    expect(run(2, (s) => (s === 2 ? 12 : 50), 1.4)).toEqual([2, 1]);
  });

  it("one slow moment changes nothing", () => {
    const rate = new FrameRate(2);
    let now = 0;
    for (let i = 0; i < 600; i++) { now += i > 200 && i < 215 ? 60 : 1000 / 60; expect(rate.frame(now, 2)).toBe(2); }
  });
});

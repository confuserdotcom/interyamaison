import { describe, expect, it } from "vitest";
import { REST, type Swing, nudge, pendulumLength, period, step } from "./pendulum";

const run = (start: Swing, length: number, seconds: number, damping?: number) => {
  let s = start;
  for (let t = 0; t < seconds; t += 1 / 60) s = step(s, length, 1 / 60, damping);
  return s;
};

describe("pendulum", () => {
  it("stays at rest when nothing pushes it", () => {
    expect(run(REST, 1, 2)).toEqual(REST);
  });

  it("settles back to vertical after a push", () => {
    const s = run(nudge(REST, 1), pendulumLength(1.6), 12);
    expect(Math.abs(s.angle)).toBeLessThan(1e-3);
    expect(Math.abs(s.velocity)).toBeLessThan(1e-3);
  });

  it("swings with the textbook period when nothing slows it", () => {
    const length = 1;
    let s: Swing = { angle: 0.05, velocity: 0 };
    let t = 0, crossings = 0, first = 0, last = 0;
    while (crossings < 5) {
      const next = step(s, length, 1 / 240, 0);
      t += 1 / 240;
      if (s.angle > 0 && next.angle <= 0) {
        crossings++;
        if (crossings === 1) first = t;
        last = t;
      }
      s = next;
    }
    expect((last - first) / 4).toBeCloseTo(period(length), 2);
  });

  it("makes a tall mirror swing slower than a small one", () => {
    expect(period(pendulumLength(2))).toBeGreaterThan(period(pendulumLength(0.5)));
  });

  it("gives the same result whether a frame is long or cut in two", () => {
    const start: Swing = { angle: 0.1, velocity: 0.3 };
    const once = step(start, 1, 1 / 30);
    const twice = step(step(start, 1, 1 / 60), 1, 1 / 60);
    expect(once.angle).toBeCloseTo(twice.angle, 3);
  });

  it("caps a push", () => {
    expect(nudge(REST, 50).velocity).toBe(0.45);
    expect(nudge(REST, -50).velocity).toBe(-0.45);
  });
});

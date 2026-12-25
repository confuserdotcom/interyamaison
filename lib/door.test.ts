import { describe, expect, it } from "vitest";
import { FACING, filmPose } from "./door";

const steps = Array.from({ length: 481 }, (_, i) => i / 480);

describe("the film's drone path", () => {
  it("closes: the last picture runs into the first", () => {
    const a = filmPose(0), b = filmPose(1);
    for (let i = 0; i < 3; i++) {
      expect(b.position[i]).toBeCloseTo(a.position[i], 6);
      expect(b.target[i]).toBeCloseTo(a.target[i], 6);
    }
  });
  it("keeps inside the room, over the furniture and under the lanterns", () => {
    for (const { position: [x, y, z] } of steps.map(filmPose)) {
      expect(Math.abs(x)).toBeLessThan(2.2);
      expect(y).toBeGreaterThan(1.5);
      expect(y).toBeLessThan(1.95);
      expect(z).toBeGreaterThan(0.5);
      expect(z).toBeLessThan(4.9);
    }
  });
  it("never lurches: every step of the camera is small and even", () => {
    for (let i = 1; i < steps.length; i++) {
      const a = filmPose(steps[i - 1]).position, b = filmPose(steps[i]).position;
      expect(Math.hypot(...a.map((v, k) => v - b[k]))).toBeLessThan(0.045);
    }
  });
  it("faces the wall with the piece where it lands", () => {
    const { position, target } = filmPose(FACING);
    expect(position[2]).toBeGreaterThan(4.5);
    expect(target[2]).toBeLessThan(position[2] - 2);
  });
});

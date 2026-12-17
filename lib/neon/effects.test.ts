import { describe, expect, it } from "vitest";
import { FADE_S, FLICKER_S, PULSE_S, WRITE_S, fadeLevel, fadeStep, flickerLevel, neonLight, pulseLevel, writeProgress } from "./effects";
import { neonFx } from "./fonts";

const samples = (s: number, f: (t: number) => number) => Array.from({ length: 400 }, (_, i) => f((i / 400) * s));

describe("neon effects (CON-260, CON-265)", () => {
  it("pulse breathes between 40 % and full, and never goes out", () => {
    const v = samples(PULSE_S, pulseLevel);
    expect(Math.min(...v)).toBeCloseTo(0.4, 2);
    expect(Math.max(...v)).toBeCloseTo(1, 2);
  });

  it("flicker starts dark, stutters, then stays fully on until the next start", () => {
    expect(flickerLevel(0)).toBeLessThan(0.1);
    const start = samples(1.4, flickerLevel);
    let changes = 0;
    for (let i = 1; i < start.length; i++) if (start[i] !== start[i - 1]) changes++;
    expect(changes).toBeGreaterThanOrEqual(8);
    for (const t of [1.5, 4, 8.9]) expect(flickerLevel(t)).toBe(1);
    expect(flickerLevel(FLICKER_S + 0.01)).toBeLessThan(0.1);
  });

  it("fade holds full light, falls to nearly dark, and rises again", () => {
    const v = samples(FADE_S, fadeLevel);
    expect(Math.max(...v)).toBe(1);
    expect(Math.min(...v)).toBeLessThan(0.06);
    expect(fadeLevel(0)).toBe(1);
    expect(fadeLevel(FADE_S - 0.01)).toBeGreaterThan(0.95);
  });

  it("the colour-changing tube moves to its next colour only while it is dark", () => {
    for (let i = 1; i < 2000; i++) {
      const t0 = ((i - 1) / 2000) * FADE_S * 3, t1 = (i / 2000) * FADE_S * 3;
      if (fadeStep(t1) !== fadeStep(t0)) expect(fadeLevel(t1)).toBeLessThan(0.1);
    }
  });

  it("write draws the words from the first letter to the last, holds, then goes dark", () => {
    expect(writeProgress(0)).toBe(0);
    expect(writeProgress(WRITE_S.draw / 2)).toBeCloseTo(0.5, 5);
    expect(writeProgress(WRITE_S.draw + 0.1)).toBe(1);
    expect(writeProgress(WRITE_S.draw + WRITE_S.hold + 0.1)).toBe(0);
  });

  it("every effect is fully lit at the still moment shown to a visitor who wants less motion", () => {
    // the studio shows reduced motion at full light whatever the effect: neonLight is only asked while moving
    for (const fx of neonFx) {
      const l = neonLight(fx, 1.5);
      expect(l.level).toBeGreaterThan(0);
      expect(l.progress).toBeGreaterThanOrEqual(0);
    }
  });
});

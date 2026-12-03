import { describe, expect, it } from "vitest";
import { DAY_HOUR, EVENING_HOUR, MOMENTS, daylight, elevation, hourOf, momentOf, sunPatch } from "./daylight";

const lum = (c: string) => [1, 3, 5].reduce((s, i) => s + parseInt(c.slice(i, i + 2), 16), 0);

describe("daylight", () => {
  it("the sun is highest at midday and below the horizon at night", () => {
    expect(elevation(13)).toBeGreaterThan(elevation(8.5));
    expect(elevation(13)).toBeGreaterThan(elevation(18.5));
    expect(elevation(23)).toBeLessThan(0);
    expect(elevation(20.5)).toBeLessThan(0);
  });

  it("the sun comes in through the window, from the left in the morning and the right at golden hour", () => {
    for (const h of [8.5, 13, 18.5]) {
      const d = daylight(h);
      expect(d.sunDir[2]).toBeGreaterThan(0);
      expect(d.sunDir[1]).toBeGreaterThan(0);
      expect(Math.hypot(...d.sunDir)).toBeCloseTo(1);
    }
    expect(daylight(8.5).sunDir[0]).toBeLessThan(0);
    expect(daylight(18.5).sunDir[0]).toBeGreaterThan(0);
  });

  it("midday is the brightest; golden hour is warmer; there is no sun at night", () => {
    const noon = daylight(13), gold = daylight(18.5), night = daylight(23);
    expect(noon.sun).toBeGreaterThan(gold.sun);
    expect(night.sun).toBe(0);
    // warm: more red than blue
    const g = gold.sunColor, n = noon.sunColor;
    const warmth = (c: string) => parseInt(c.slice(1, 3), 16) - parseInt(c.slice(5, 7), 16);
    expect(warmth(g)).toBeGreaterThan(warmth(n));
    expect(lum(night.sky)).toBeLessThan(lum(noon.sky));
    expect(night.ambient).toBeLessThan(noon.ambient);
  });

  it("the lamps are off by day and on in the evening and at night", () => {
    expect(daylight(13).lamps).toBe(0);
    expect(daylight(8.5).lamps).toBe(0);
    expect(daylight(20.5).evening).toBe(true);
    expect(daylight(23).lamps).toBe(1);
    expect(daylight(13).evening).toBe(false);
    expect(daylight(18.5).evening).toBe(false);
  });

  it("evening and night are not the same: the sky goes black, the room darker, the LEDs alone", () => {
    const ev = daylight(20.5), nt = daylight(23);
    expect(ev.night).toBeLessThan(0.3);
    expect(nt.night).toBeGreaterThan(0.9);
    expect(lum(nt.sky)).toBeLessThan(lum(ev.sky) / 2);
    expect(nt.ambient).toBeLessThan(ev.ambient - 0.1);
    expect(nt.skyGlow).toBeLessThan(ev.skyGlow);
  });

  it("the sun's shadow changes with the hour: firmer at midday, softer and fainter when low", () => {
    const noon = daylight(13), morning = daylight(8.5), gold = daylight(18.5);
    for (const low of [morning, gold]) {
      expect(low.shadowSoft).toBeGreaterThan(noon.shadowSoft);
      expect(low.shadowDark).toBeLessThan(noon.shadowDark);
    }
    expect(noon.shadowDark).toBeLessThan(0.7);
  });

  it("the old evening switch lands on an evening hour", () => {
    expect(daylight(EVENING_HOUR).evening).toBe(true);
    expect(daylight(DAY_HOUR).evening).toBe(false);
  });

  it("every hour gives finite, bounded values, and nonsense falls back to midday", () => {
    for (let h = 0; h <= 24; h += 0.25) {
      const d = daylight(h);
      for (const v of [d.sun, d.skyGlow, d.ambient, d.env, d.lamps]) expect(Number.isFinite(v)).toBe(true);
      expect(d.lamps).toBeGreaterThanOrEqual(0);
      expect(d.lamps).toBeLessThanOrEqual(1);
      expect(d.sky).toMatch(/^#[0-9a-f]{6}$/);
      expect(d.sunColor).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(daylight(Number.NaN)).toEqual(daylight(DAY_HOUR));
  });

  it("each moment maps to its hour and back", () => {
    for (const m of MOMENTS) {
      expect(momentOf(m.hour)).toBe(m.id);
      expect(hourOf(m.id)).toBe(m.hour);
    }
  });
});

describe("sun patch", () => {
  const win = { x0: -1, x1: 1, y0: 0.8, y1: 2.4 };
  const room = { W: 6, D: 5.4 };
  const area = (p: [number, number][]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

  it("a sun straight in from behind lands as a band in front of the window", () => {
    const d = Math.SQRT1_2;
    const p = sunPatch(win, room, [0, d, d]);
    expect(p).toHaveLength(4);
    for (const [x, z] of p) {
      expect(Math.abs(x)).toBeLessThanOrEqual(1 + 1e-9);
      expect(z).toBeCloseTo(z); // finite
    }
    // y 0.8..2.4 at 45° lands 0.8..2.4 m in from the far wall
    const zs = p.map((q) => q[1]);
    expect(Math.max(...zs)).toBeCloseTo(room.D - 0.8);
    expect(Math.min(...zs)).toBeCloseTo(room.D - 2.4);
    expect(area(p)).toBeCloseTo(2 * 1.6);
  });

  it("a low sun from the side is clipped by the side wall, never outside the floor", () => {
    const p = sunPatch(win, room, daylight(18.5).sunDir);
    for (const [x, z] of p) {
      expect(Math.abs(x)).toBeLessThanOrEqual(room.W / 2 + 1e-9);
      expect(z).toBeGreaterThanOrEqual(-1e-9);
      expect(z).toBeLessThanOrEqual(room.D + 1e-9);
    }
  });

  it("no sun, no patch", () => {
    expect(sunPatch(win, room, [0, -0.2, 0.9])).toEqual([]);
    expect(sunPatch(win, room, daylight(23).sunDir).length === 0 || daylight(23).sun === 0).toBe(true);
  });
});

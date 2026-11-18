import { describe, expect, it } from "vitest";
import { DAY_END, DAY_START, SPEED, dayProgress, hands, holdFor, hourAt, hourLabel, trackShift } from "./atelierDay";
import { archClip, archProgress, startWidth } from "./archReveal";
import { ASSEMBLE_DONE, PIECES, assembleTargets } from "./logoAssembly";
import { scrollProgress, stagger } from "./scrollScene";

describe("stagger", () => {
  it("starts each step after the one before and ends at 1", () => {
    const at = (p: number) => stagger(p, 4, 0.1, 0.1, 0.2);
    expect(at(0)).toEqual([0, 0, 0, 0]);
    expect(at(1)).toEqual([1, 1, 1, 1]);
    for (let p = 0; p <= 1; p += 0.01) {
      const k = at(p);
      for (let i = 1; i < k.length; i++) expect(k[i]).toBeLessThanOrEqual(k[i - 1]);
    }
  });
});

describe("a day at the atelier", () => {
  it("runs while the held section scrolls past: top at the screen top to bottom at the screen bottom", () => {
    const vh = 900, sec = vh + 930;
    expect(dayProgress(100, sec, vh)).toBe(0);
    expect(dayProgress(0, sec, vh)).toBe(0);
    expect(dayProgress(-465, sec, vh)).toBeCloseTo(0.5, 5);
    expect(dayProgress(-930, sec, vh)).toBe(1);
    expect(dayProgress(-2000, sec, vh)).toBe(1);
    expect(dayProgress(0, vh, vh)).toBe(1); // nothing to hold for
  });
  it("holds the strip for its slide distance, the strip a little faster than the page", () => {
    expect(holdFor(2600, 1440)).toBeCloseTo(1160 / SPEED);
    expect(holdFor(900, 1440)).toBe(0);
    // desktop: about one screen; phone: under two
    const desk = holdFor(6 * 414 + 14 * 5 + 2 * 248, 1440), phone = holdFor(6 * (0.78 * 390) + 14 * 5 + 2 * 20, 390);
    expect(desk / 900).toBeLessThan(1.5);
    expect(phone / 844).toBeLessThan(1.9);
  });
  it("slides the track until its last scene meets the right edge", () => {
    expect(trackShift(0, 2600, 1440)).toBeCloseTo(0);
    expect(trackShift(1, 2600, 1440)).toBe(-1160);
    expect(trackShift(0.5, 2600, 1440)).toBe(-580);
    expect(trackShift(1, 900, 1440)).toBeCloseTo(0); // a strip narrower than the screen stays put
    expect(trackShift(2, 2600, 1440)).toBe(-1160);
  });
  it("gives each scene a fair stretch of scroll", () => {
    // phone: a scene 78vw wide crosses at SPEED px per px of scroll
    expect((0.78 * 390) / SPEED).toBeGreaterThan(200);
  });
  it("runs the clock from 8 h to 18 h", () => {
    expect(hourAt(0)).toBe(DAY_START);
    expect(hourAt(1)).toBe(DAY_END);
    expect(hourAt(0.5)).toBe(13);
    expect(hands(9)).toEqual({ hour: 270, minute: 0 });
    expect(hands(12.5)).toEqual({ hour: 15, minute: 180 });
    expect(hands(18).hour).toBe(180);
  });
  it("writes the hour as people do", () => {
    expect(hourLabel(8, "fr")).toBe("8 h");
    expect(hourLabel(17.9, "fr")).toBe("17 h");
    expect(hourLabel(8, "en")).toBe("8 am");
    expect(hourLabel(12.2, "en")).toBe("12 pm");
    expect(hourLabel(18, "en")).toBe("6 pm");
  });
});

describe("through the arch", () => {
  it("starts once the photo is a fifth of the way up and is open at 15% from the top", () => {
    expect(archProgress(900, 900)).toBe(0);
    expect(archProgress(720, 900)).toBe(0);
    expect(archProgress(427.5, 900)).toBeCloseTo(0.5, 5);
    expect(archProgress(136, 900)).toBeLessThan(1);
    expect(archProgress(135, 900)).toBeCloseTo(1, 5);
    expect(archProgress(0, 900)).toBe(1);
  });
  it("starts as a narrow arch with a half-circle top", () => {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const c = archClip(0, w, h);
      const width = w - 2 * c.side;
      expect(width / w).toBeCloseTo(startWidth(w), 5);
      expect(c.radius).toBeCloseTo(width / 2, 5);
      expect(c.top).toBeGreaterThan(0);
      expect(c.scale).toBeCloseTo(1.12);
    }
  });
  it("ends filling the whole photo, square, unzoomed", () => {
    const c = archClip(1, 1440, 900);
    expect(c.side).toBeCloseTo(0);
    expect(c.top).toBeCloseTo(0);
    expect(c.radius).toBeCloseTo(0);
    expect(c.scale).toBeCloseTo(1);
    expect(c.css).toBe("inset(0.0px 0.0px 0px 0.0px round 0.0px 0.0px 0px 0px)");
  });
  it("only ever widens as the page scrolls down", () => {
    let last = -1;
    for (let p = 0; p <= 1; p += 0.02) {
      const c = archClip(p, 1440, 900), width = 1440 - 2 * c.side;
      expect(width).toBeGreaterThanOrEqual(last);
      expect(c.radius).toBeLessThanOrEqual(width / 2 + 1e-9);
      last = width;
    }
  });
});

describe("the logo assembling", () => {
  it("has six pieces, each starting off its place", () => {
    expect(PIECES.length).toBe(6);
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(6);
    for (const p of PIECES) expect(Math.hypot(p.dx, p.dy)).toBeGreaterThan(150);
  });
  it("brings them home one after the other, all home before the drawing leaves", () => {
    expect(assembleTargets(0).every((k) => k === 0)).toBe(true);
    expect(assembleTargets(ASSEMBLE_DONE).every((k) => k === 1)).toBe(true);
    expect(ASSEMBLE_DONE).toBeLessThan(0.75);
    // the progress at which the drawing is fully done: its bottom well above the screen's bottom
    const vh = 900, hgt = 600, top = vh - ASSEMBLE_DONE * (vh - (vh * 0.45 - hgt));
    expect(scrollProgress(top, hgt, vh)).toBeCloseTo(ASSEMBLE_DONE, 5);
    expect(top + hgt).toBeLessThan(vh * 1.05);
  });
});

import { describe, expect, it } from "vitest";
import { scrollProgress } from "./scrollScene";
import { WALL_DONE, WALL_STEPS, wallDone, wallTargets } from "./wallFill";
import { configLink, roomPages } from "./roomPages";
import { fromQuery } from "./mirror";

describe("wallTargets", () => {
  it("starts with a bare wall and ends with everything up", () => {
    expect(wallTargets(0).every((k) => k === 0)).toBe(true);
    expect(wallTargets(1).every((k) => k === 1)).toBe(true);
    expect(wallTargets(WALL_DONE).every((k) => k === 1)).toBe(true);
  });
  it("puts the pieces up in order, one after the other", () => {
    for (let p = 0; p <= 1; p += 0.01) {
      const k = wallTargets(p);
      for (let i = 1; i < k.length; i++) expect(k[i]).toBeLessThanOrEqual(k[i - 1]);
    }
    // there is a moment where the first piece is up and the last has not started
    expect(wallTargets(0.25)[0]).toBe(1);
    expect(wallTargets(0.25)[WALL_STEPS.length - 1]).toBe(0);
  });
  it("never takes a piece down while scrolling down", () => {
    let last = wallTargets(0);
    for (let p = 0; p <= 1; p += 0.005) {
      const k = wallTargets(p);
      k.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(last[i]));
      last = k;
    }
  });
  it("on a phone, keeps the steps far enough apart that easing cannot merge them", () => {
    // a 210px drawing on a 844px phone screen: the scroll range is about 670px
    const range = 844 - (844 * 0.45 - 210);
    const pxAt = (p: number) => p * range;
    const sunUp = pxAt(0.03 + 0.12), guidesStart = pxAt(0.03 + 3 * 0.2);
    expect(guidesStart - sunUp).toBeGreaterThanOrEqual(300);
    expect(wallTargets(0.2, true)[0]).toBe(1);
    expect(wallTargets(0.6, true)[3]).toBe(0);
    expect(wallDone(true)).toBeLessThan(0.8); // done with the drawing still on screen
    expect(wallTargets(1, true).every((k) => k === 1)).toBe(true);
  });
  it("spreads the wall over at least 450px of scroll, and finishes with the drawing on screen", () => {
    // a 480px drawing on a 900px screen
    const at = (pred: (k: number[]) => boolean) => {
      for (let top = 900; top > -1000; top -= 1) if (pred(wallTargets(scrollProgress(top, 480, 900)))) return top;
      return NaN;
    };
    const start = at((k) => k[0] > 0.05), end = at((k) => k.every((v) => v === 1));
    expect(start - end).toBeGreaterThanOrEqual(450);
    expect(end).toBeGreaterThan(80); // the drawing's top is still well on screen
  });
});

describe("copy and link", () => {
  it("has the wall copy in both languages", () => {
    for (const lang of ["fr", "en"] as const) {
      const ui = roomPages[lang].ui;
      for (const k of ["wallH", "wallSub", "wallCta", "wallAlt"]) expect(ui[k], `${lang}.${k}`).toBeTruthy();
    }
  });
  it("opens the sunburst idea in the configurator, in the living room", () => {
    const sun = roomPages.fr.rooms.salon.ideas[0];
    expect(sun.spec.shape).toBe("sun");
    const spec = fromQuery(new URLSearchParams(configLink("fr", "salon", sun).split("?")[1]));
    expect(spec.room).toBe("living");
    expect(spec.shape).toBe("sun");
  });
});

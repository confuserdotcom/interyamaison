import { describe, expect, it } from "vitest";
import { scrollProgress } from "./scrollScene";
import { WALL_DONE, WALL_STEPS, wallTargets } from "./wallFill";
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

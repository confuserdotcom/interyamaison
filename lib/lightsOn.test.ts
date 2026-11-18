import { describe, expect, it } from "vitest";
import { approach, LIGHT_TONES, scrollProgress, scrollTargets, toneColor, toneIndex, TONE_RGB } from "./lightsOn";
import { configLink, roomPages } from "./roomPages";
import { fromQuery, toneIds } from "./mirror";

describe("scrollProgress", () => {
  it("is 0 before the section enters and 1 once it has passed", () => {
    expect(scrollProgress(1200, 700, 900)).toBe(0);
    expect(scrollProgress(900, 700, 900)).toBe(0);
    expect(scrollProgress(-500, 700, 900)).toBe(1);
  });
  it("only grows as the reader scrolls down", () => {
    let last = -1;
    for (let top = 900; top >= -400; top -= 10) {
      const p = scrollProgress(top, 700, 900);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
  });
});

describe("scrollTargets", () => {
  it("starts dark and cool, ends lit and warm", () => {
    expect(scrollTargets(0)).toEqual({ on: 0, tone: 0 });
    expect(scrollTargets(1)).toEqual({ on: 1, tone: 1 });
  });
  // a 480px drawing on a 900px screen, as on a laptop
  const first = (pred: (t: { on: number; tone: number }) => boolean) => {
    for (let top = 900; top > -1000; top -= 1) if (pred(scrollTargets(scrollProgress(top, 480, 900)))) return top;
    return NaN;
  };
  it("spreads the light over at least 450px of scroll", () => {
    expect(first((t) => t.on >= 0.05) - first((t) => t.on >= 0.95)).toBeGreaterThanOrEqual(450);
  });
  it("is fully lit before the tone starts moving", () => {
    expect(scrollTargets(0.72).on).toBe(1);
    expect(scrollTargets(0.72).tone).toBe(0);
  });
  it("reaches warm while at least 80% of the drawing is still on screen", () => {
    expect(first((t) => t.tone >= 1)).toBeGreaterThan(-0.2 * 480);
  });
});

describe("approach", () => {
  it("takes many frames to go from dark to lit, then settles exactly", () => {
    let v = 0, frames = 0;
    while (v !== 1 && frames < 1000) { v = approach(v, 1); frames++; }
    expect(v).toBe(1);
    expect(frames).toBeGreaterThan(55); // about a second at 60 fps
  });
});

describe("tones", () => {
  it("maps positions to the three colours and indexes", () => {
    expect(toneColor(0)).toEqual(TONE_RGB[0]);
    expect(toneColor(0.5)).toEqual(TONE_RGB[1]);
    expect(toneColor(1)).toEqual(TONE_RGB[2]);
    expect([0, 0.2, 0.5, 0.8, 1].map(toneIndex)).toEqual([0, 0, 1, 2, 2]);
  });
  it("labels, colours and links share one order, cool to warm", () => {
    expect([...LIGHT_TONES].sort()).toEqual([...toneIds].sort());
    expect(LIGHT_TONES).toEqual(["cool", "neutral", "warm"]);
    expect(roomPages.fr.ui.lightsTones.split("|")).toEqual(["Froide", "Neutre", "Chaude"]);
    expect(roomPages.en.ui.lightsTones.split("|")).toEqual(["Cool", "Neutral", "Warm"]);
    // the warm glow is the most orange: least blue
    expect(TONE_RGB[2][2]).toBeLessThan(TONE_RGB[0][2]);
  });
  it("each tone's link opens the configurator backlit, in that tone", () => {
    for (const tone of LIGHT_TONES) {
      const href = configLink("fr", "salle-de-bain", { t: "", d: "", spec: { led: "back", tone } });
      const spec = fromQuery(new URLSearchParams(href.split("?")[1]));
      expect(spec.led).toBe("back");
      expect(spec.tone).toBe(tone);
      expect(spec.room).toBe("bath");
    }
  });
});

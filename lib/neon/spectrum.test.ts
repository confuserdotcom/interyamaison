import { describe, expect, it } from "vitest";
import { FAR, PRESETS, TUBES, colorLabel, hueHex, hueOf, nearestLed, neonHex, parseNeonColor } from "./spectrum";

describe("the neon colour list", () => {
  it("has unique ids and real six-digit colours", () => {
    expect(new Set(TUBES.map((t) => t.id)).size).toBe(TUBES.length);
    for (const t of TUBES) expect(t.hex).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("keeps every colour older links used", () => {
    for (const id of ["warm", "white", "pink", "red", "blue", "green", "purple", "rgb"]) expect(parseNeonColor(id)).toBe(id);
  });
  it("shows presets that are all tubes", () => {
    for (const id of PRESETS) expect(TUBES.some((t) => t.id === id)).toBe(true);
  });
});

describe("reading a colour from a link", () => {
  it("takes hex with or without #, in any case", () => {
    expect(parseNeonColor("#12ABef")).toBe("#12abef");
    expect(parseNeonColor("12abef")).toBe("#12abef");
  });
  it("turns a hex that is a tube's colour into that tube", () => {
    expect(parseNeonColor("ff4fa0")).toBe("pink");
  });
  it("refuses anything else", () => {
    for (const v of [null, "", "#fff", "nope", "#12345g", "javascript:1", "#1234567"]) expect(parseNeonColor(v)).toBeNull();
  });
});

describe("the nearest real tube", () => {
  it("is the tube itself for a tube", () => {
    for (const t of TUBES) expect(nearestLed(t.id)).toMatchObject({ tube: { id: t.id }, distance: 0, far: false });
  });
  it("is close for a colour near a tube", () => {
    const n = nearestLed("#ff5aa5");
    expect(n.tube.id).toBe("pink");
    expect(n.far).toBe(false);
  });
  it("is flagged far for a colour no tube shows", () => {
    const n = nearestLed("#5a3d1f"); // a brown: no tube glows brown
    expect(n.distance).toBeGreaterThan(FAR);
    expect(n.far).toBe(true);
  });
  it("finds a warm white for a candle-ish orange-white", () => {
    expect(["warm", "candle", "neutral"]).toContain(nearestLed("#ffcc88").tube.id);
  });
});

describe("the hue wheel", () => {
  it("gives lit colours round the wheel", () => {
    expect(hueHex(0)).toBe("#ff3333");
    expect(hueHex(120)).toBe("#33ff33");
    expect(hueHex(240)).toBe("#3333ff");
    expect(hueHex(360)).toBe(hueHex(0));
  });
  it("reads a hue back", () => {
    for (const h of [0, 45, 120, 200, 300]) expect(Math.abs(hueOf(hueHex(h)) - h)).toBeLessThanOrEqual(1);
  });
});

describe("names and colours to draw", () => {
  it("names tubes and hex", () => {
    expect(colorLabel("amber", "fr")).toBe("Ambre");
    expect(colorLabel("#12abef", "en")).toBe("#12ABEF");
    expect(colorLabel("rgb", "en")).toMatch(/Multicolour/);
  });
  it("draws hex as given and rgb as its still colour", () => {
    expect(neonHex("#12abef")).toBe("#12abef");
    expect(neonHex("warm")).toBe("#ffc27a");
    expect(neonHex("rgb")).toMatch(/^#[0-9a-f]{6}$/);
  });
});

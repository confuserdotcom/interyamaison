import { describe, expect, it } from "vitest";
import { EXPORT_MAX, EXPORT_MIN, exportName, exportSize, jitter } from "./exportSize";

describe("exportSize", () => {
  it("draws the desktop view at 2.5 times, keeping its shape", () => {
    const s = exportSize(979, 900, 16384);
    expect(s.width).toBe(2448);
    expect(s.width / s.height).toBeCloseTo(979 / 900, 2);
  });
  it("stops at 3000 px on the long side for a big screen", () => {
    expect(exportSize(1700, 1000, 16384)).toEqual({ width: EXPORT_MAX, height: 1765 });
  });
  it("draws a small view at 2.5 times its size", () => {
    expect(exportSize(390, 456, 16384)).toEqual({ width: 975, height: 1140 });
  });
  it("never asks the card for more than it can draw in one piece", () => {
    const s = exportSize(1440, 900, 2048);
    expect(Math.max(s.width, s.height)).toBeLessThanOrEqual(2048);
  });
  it("is worth downloading even from a tiny view", () => {
    expect(Math.max(...Object.values(exportSize(200, 150, 16384)))).toBeGreaterThanOrEqual(EXPORT_MIN);
  });
  it("asks for less after running out of memory, but not to nothing", () => {
    const a = exportSize(979, 900, 16384), b = exportSize(979, 900, 16384, 1), c = exportSize(979, 900, 16384, 2);
    expect(b.width).toBeLessThan(a.width);
    expect(c.width).toBeLessThan(b.width);
    expect(c.width).toBeGreaterThan(1000);
  });
});

describe("jitter", () => {
  it("spreads the frames inside one pixel, centred on zero", () => {
    const j = jitter(8);
    expect(j).toHaveLength(8);
    for (const [x, y] of j) { expect(Math.abs(x)).toBeLessThan(1); expect(Math.abs(y)).toBeLessThan(1); }
    expect(j.reduce((s, p) => s + p[0], 0)).toBeCloseTo(0, 10);
    expect(j.reduce((s, p) => s + p[1], 0)).toBeCloseTo(0, 10);
    expect(new Set(j.map((p) => p.join())).size).toBe(8);
  });
});

it("names the file after the mirror", () => {
  expect(exportName("arch", 80, 160)).toBe("interya-arch-80x160.jpg");
});

import { describe, expect, it } from "vitest";
import { FRAME_WIDTH, offset, outerOutline, shapeOutline } from "./mirror";
import { isMitred, mitres } from "./mitre";

const fw = FRAME_WIDTH.regular;
const frame = (shape: string, fo = "follow") => {
  const spec = { shape, width: 80, height: 120, frame: "oak", fo, custom: null } as never;
  const edge = fo === "follow" ? shapeOutline(spec, 240) : outerOutline(spec, 240);
  return mitres(edge, offset(edge, fw));
};
const len = ([a, b]: [number, number][]) => Math.hypot(b[0] - a[0], b[1] - a[1]);

describe("mitres: where two lengths of a wood frame meet (CON-27)", () => {
  it("a rectangle has one at each corner, on the diagonal, across the moulding", () => {
    const m = frame("rect");
    expect(m).toHaveLength(4);
    for (const s of m) {
      const [[x0, y0], [x1, y1]] = s;
      // outward from the corner, at 45 degrees
      expect(Math.abs(Math.abs(x1 - x0) - Math.abs(y1 - y0))).toBeLessThan(0.004);
      expect(Math.sign(x1 - x0)).toBe(Math.sign(x0));
      expect(Math.sign(y1 - y0)).toBe(Math.sign(y0));
      // across the moulding: its width where the corner is rounded (the outside is rounded about the
      // same centre), up to its diagonal on a sharp one
      expect(len(s)).toBeGreaterThan(fw * 0.95);
      expect(len(s)).toBeLessThan(fw * Math.SQRT2 * 1.05);
    }
  });

  it("an arch has them at its two bottom corners only: the curve is bent, not joined", () => {
    const m = frame("arch");
    expect(m).toHaveLength(2);
    for (const [[, y]] of m) expect(y).toBeLessThan(0);
  });

  it("a hexagonal frame has six", () => {
    expect(frame("round", "hex")).toHaveLength(6);
  });

  it("a round frame has none", () => {
    expect(frame("round")).toHaveLength(0);
  });

  it("only outlines made of straight lengths are mitred", () => {
    expect(isMitred({ shape: "rect", fo: "follow" })).toBe(true);
    expect(isMitred({ shape: "arch", fo: "follow" })).toBe(true);
    expect(isMitred({ shape: "round", fo: "oct" })).toBe(true);
    // a sun, an oval or an organic frame is cut in one piece on the CNC
    for (const shape of ["sun", "oval", "organic", "wavy", "capsule", "round"]) expect(isMitred({ shape, fo: "follow" })).toBe(false);
    expect(isMitred({ shape: "rect", fo: "rounded" })).toBe(false);
  });
});

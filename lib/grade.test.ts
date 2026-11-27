import { describe, expect, it } from "vitest";
import { GRADES, NEUTRAL, gradeAt, gradeColor, lutData } from "./grade";

describe("grade", () => {
  it("the neutral grade changes nothing", () => {
    for (const c of [[0, 0, 0], [1, 1, 1], [0.2, 0.5, 0.8], [0.9, 0.1, 0.4]] as [number, number, number][])
      gradeColor(c, NEUTRAL).forEach((v, i) => expect(v).toBeCloseTo(c[i], 6));
  });

  it("warmth pushes grey towards amber", () => {
    const [r, , b] = gradeColor([0.5, 0.5, 0.5], { ...NEUTRAL, warmth: 0.5 });
    expect(r).toBeGreaterThan(b);
  });

  it("contrast darkens the shadows and brightens the highlights, mid grey stays", () => {
    const g = { ...NEUTRAL, contrast: 0.5 };
    expect(gradeColor([0.2, 0.2, 0.2], g)[0]).toBeLessThan(0.2);
    expect(gradeColor([0.8, 0.8, 0.8], g)[0]).toBeGreaterThan(0.8);
    expect(gradeColor([0.5, 0.5, 0.5], g)[0]).toBeCloseTo(0.5, 6);
  });

  it("lift raises black and keeps white", () => {
    const g = { ...NEUTRAL, lift: 0.05 };
    expect(gradeColor([0, 0, 0], g)[0]).toBeCloseTo(0.05);
    expect(gradeColor([1, 1, 1], g)[0]).toBeCloseTo(1);
  });

  it("every room's grade stays gentle: no channel moves more than 12 %", () => {
    for (const room of Object.keys(GRADES) as (keyof typeof GRADES)[])
      for (const evening of [false, true]) {
        const g = gradeAt(room, evening);
        for (let v = 0; v <= 1; v += 0.125)
          for (const c of [[v, v, v], [v, 0.3, 0.6], [0.7, v, 0.2]] as [number, number, number][])
            gradeColor(c, g).forEach((x, i) => {
              expect(x).toBeGreaterThanOrEqual(0);
              expect(x).toBeLessThanOrEqual(1);
              expect(Math.abs(x - c[i])).toBeLessThan(0.12);
            });
      }
  });

  it("the table is laid out red fastest, as postprocessing's neutral table is", () => {
    const n = 4, d = lutData(NEUTRAL, n);
    expect(d.length).toBe(n ** 3 * 4);
    const at = (r: number, g: number, b: number) => (r + g * n + b * n * n) * 4;
    expect(d[at(3, 0, 0)]).toBeCloseTo(1);
    expect(d[at(0, 3, 0) + 1]).toBeCloseTo(1);
    expect(d[at(0, 0, 3) + 2]).toBeCloseTo(1);
    expect(d[at(1, 2, 3) + 3]).toBe(1);
  });
});

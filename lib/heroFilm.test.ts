import { statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { filmSrc, HERO_FILM, HERO_FILM_BUDGET, type HeroFilm, inSun } from "./heroFilm";

const films = Object.entries(HERO_FILM).filter((e): e is [string, HeroFilm] => e[1] !== null);
const size = (src: string) => statSync(join(process.cwd(), "public", src)).size;

describe("the hero's film (CON-412)", () => {
  test.each(films)("%s: the files exist and stay within budget", (_, f) => {
    expect(size(f.av1)).toBeLessThanOrEqual(HERO_FILM_BUDGET.av1);
    expect(size(f.h264)).toBeLessThanOrEqual(HERO_FILM_BUDGET.h264);
    expect(size(f.poster)).toBeGreaterThan(0);
  });

  test("AV1 only when the browser is sure, else H.264", () => {
    const f = HERO_FILM.wide;
    expect(filmSrc(f, () => "probably")).toBe(f.av1);
    expect(filmSrc(f, () => "maybe")).toBe(f.h264);
    expect(filmSrc(f, () => "")).toBe(f.h264);
  });

  test("the sunlit moment", () => {
    const f = { ...HERO_FILM.wide, sun: [2, 4] as [number, number] };
    expect([0, 2, 3.9, 4, 20].map((t) => inSun(f, t))).toEqual([false, true, true, false, false]);
  });
});

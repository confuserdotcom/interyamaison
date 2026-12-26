import { statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { DEFAULT_HERO_FILM, filmSrc, HERO_FILM_BUDGET, HERO_FILMS, inSun, isHeroFilm } from "./heroFilm";

const films = Object.entries(HERO_FILMS).flatMap(([id, f]) => [[`${id} wide`, f.wide], [`${id} tall`, f.tall]] as const);
const wide = HERO_FILMS[DEFAULT_HERO_FILM].wide;
const size = (src: string) => statSync(join(process.cwd(), "public", src)).size;

describe("the hero's film (CON-412)", () => {
  test.each(films)("%s: the files exist and stay within budget", (_, f) => {
    expect(size(f.av1)).toBeLessThanOrEqual(HERO_FILM_BUDGET.av1);
    expect(size(f.h264)).toBeLessThanOrEqual(HERO_FILM_BUDGET.h264);
    expect(size(f.poster)).toBeGreaterThan(0);
  });

  test("the phone loop is lighter in both codecs", () => {
    const tall = HERO_FILMS.v7.tall;
    for (const codec of ["av1", "h264"] as const) {
      expect(size(tall.phone[codec])).toBeLessThan(size(tall[codec]) * 0.9);
    }
  });

  test("AV1 only when the browser is sure, else H.264", () => {
    const f = wide;
    expect(filmSrc(f, () => "probably")).toBe(f.av1);
    expect(filmSrc(f, () => "maybe")).toBe(f.h264);
    expect(filmSrc(f, () => "")).toBe(f.h264);
  });

  test("the sunlit moment", () => {
    const f = { ...wide, sun: [2, 4] as [number, number] };
    expect([0, 2, 3.9, 4, 20].map((t) => inSun(f, t))).toEqual([false, true, true, false, false]);
  });

  test("only a prepared film can be chosen, and its key fits the database's rule (CON-424)", () => {
    for (const id of Object.keys(HERO_FILMS)) { expect(isHeroFilm(id)).toBe(true); expect(id).toMatch(/^[a-z0-9-]{1,40}$/); }
    for (const id of [null, undefined, "", "v99", "toString", 7]) expect(isHeroFilm(id)).toBe(false);
  });
});

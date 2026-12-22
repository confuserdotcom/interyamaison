import { describe, expect, it } from "vitest";
import { coverPhoto } from "./arrival";
import { FILM } from "./opening";

describe("the catalogue's opening (CON-368, CON-369)", () => {
  it("the film is the main catalogue's opening: its first frame is the page's main photo", () => {
    expect(coverPhoto(null)).toEqual({ src: FILM.poster, w: FILM.w, h: FILM.h, sizes: "max(100vw, 580px)" });
  });

  it("a category keeps its own photo, which says which family it is", () => {
    expect(coverPhoto("miroirs").src).not.toBe(FILM.poster);
  });
});

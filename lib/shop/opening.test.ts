import { describe, expect, it } from "vitest";
import { coverPhoto } from "./arrival";
import { FILM } from "./opening";

describe("the catalogue's opening (CON-368, CON-369)", () => {
  it("the film is the opening of the catalogue and every category: its first frame is their main photo", () => {
    expect(coverPhoto()).toEqual({ src: FILM.poster, w: FILM.w, h: FILM.h, sizes: "max(100vw, 580px)" });
  });
});

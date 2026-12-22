// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { coverPhoto } from "./arrival";
import { FILM, OPENING_SCRIPT, openingFrom } from "./opening";

const run = (search: string) => {
  window.history.replaceState(null, "", `/fr/catalogue${search}`);
  new Function(OPENING_SCRIPT)();
};

describe("the catalogue's opening (CON-368, CON-369)", () => {
  afterEach(() => document.documentElement.removeAttribute("data-opening"));

  it("the film is the main catalogue's opening: its first frame is the page's main photo", () => {
    expect(coverPhoto(null)).toEqual({ src: FILM.poster, w: FILM.w, h: FILM.h, sizes: "100vw" });
  });

  it("a category keeps its own photo, which says which family it is", () => {
    expect(coverPhoto("miroirs").src).not.toBe(FILM.poster);
  });

  it("reads only the two openings from the address; anything else is the default", () => {
    expect(openingFrom("?opening=wall")).toBe("wall");
    expect(openingFrom("?pieces=salon&opening=film")).toBe("film");
    expect(openingFrom("?opening=WALL")).toBeNull();
    expect(openingFrom("?opening=<script>")).toBeNull();
  });

  it("the pre-paint script marks the wall only: the film needs no mark, it is the default", () => {
    run("?opening=wall");
    expect(document.documentElement.dataset.opening).toBe("wall");
    document.documentElement.removeAttribute("data-opening");
    for (const q of ["", "?opening=film", "?opening=walls", "?pieces=salon"]) {
      run(q);
      expect(document.documentElement.hasAttribute("data-opening")).toBe(false);
    }
  });
});

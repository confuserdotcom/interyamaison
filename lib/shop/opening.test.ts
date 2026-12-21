// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { FILM, OPENING_SCRIPT, openingFrom } from "./opening";

const run = (search: string) => {
  window.history.replaceState(null, "", `/fr/catalogue${search}`);
  new Function(OPENING_SCRIPT)();
};

describe("the catalogue's opening switch (CON-369)", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-opening");
    document.head.querySelectorAll("link[rel=preload]").forEach((l) => l.remove());
  });

  it("reads only the two openings; anything else is today's banner", () => {
    expect(openingFrom("?opening=film")).toBe("film");
    expect(openingFrom("?pieces=salon&opening=wall")).toBe("wall");
    expect(openingFrom("?opening=FILM")).toBeNull();
    expect(openingFrom("?opening=<script>")).toBeNull();
    expect(openingFrom("")).toBeNull();
  });

  it("the pre-paint script marks the page and, for the film, starts the poster first", () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q })) as typeof window.matchMedia;
    run("?opening=film");
    expect(document.documentElement.dataset.opening).toBe("film");
    const l = document.head.querySelector<HTMLLinkElement>("link[rel=preload]");
    expect(l?.getAttribute("href")).toBe(FILM.wide.poster);
    expect(l?.getAttribute("fetchpriority")).toBe("high");
  });

  it("the wall needs no preload; no switch, no mark", () => {
    run("?opening=wall");
    expect(document.documentElement.dataset.opening).toBe("wall");
    expect(document.head.querySelector("link[rel=preload]")).toBeNull();
    document.documentElement.removeAttribute("data-opening");
    run("?opening=walls");
    expect(document.documentElement.hasAttribute("data-opening")).toBe(false);
  });
});

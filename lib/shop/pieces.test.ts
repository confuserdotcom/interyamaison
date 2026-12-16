import { describe, expect, it } from "vitest";
import { ARTWORKS, artworkName } from "./pieces";

describe("artworkName", () => {
  it("names every built-in painting in fr and en, never by its key", () => {
    for (const art of Object.keys(ARTWORKS)) {
      for (const lang of ["fr", "en"] as const) {
        const name = artworkName(art, lang);
        expect(name, `${art} in ${lang}`).not.toBe(art);
        expect(name.length).toBeGreaterThan(0);
      }
    }
  });

  it("says the painting's name in the client's language", () => {
    expect(artworkName("boat", "fr")).toBe("Voilier");
    expect(artworkName("boat", "en")).toBe("Sailboat");
  });

  it("shows an unknown key from an old link as it is, rather than nothing", () => {
    expect(artworkName("gone", "fr")).toBe("gone");
  });
});

import { describe, expect, it } from "vitest";
import { ARTWORKS, artworkName, neonHeight, neonIcon, neonSecondColor, neonTubeM, pieceFromQuery, pieceToQuery } from "./pieces";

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

describe("neon height (CON-260)", () => {
  const neon = (q: string) => { const p = pieceFromQuery("neon", new URLSearchParams(q)); if (p.kind !== "neon") throw new Error("not a neon"); return p; };
  const latin = neon("text=salam%20alikoum&font=script&w=100");
  const arabic = neon(`text=${encodeURIComponent("بيتي جميل")}&font=ruqaa&w=100`);

  it("gives an Arabic line more height, so its narrow joined letters fill the width", () => {
    expect(neonHeight(arabic)).toBeGreaterThan(neonHeight({ ...arabic, font: "script" }) * 1.5);
    expect(neonHeight(neon(`text=${encodeURIComponent("سلام")}&font=arabic&w=100`))).toBeLessThanOrEqual(85);
  });

  it("keeps the Latin height as it was", () => {
    expect(neonHeight(latin)).toBe(Math.round(Math.max(18, (100 / 12) * 1.6) + 5));
  });

  it("reckons the tube, and so the price, the same whatever the lettering", () => {
    expect(neonTubeM(arabic)).toBe(neonTubeM({ ...arabic, font: "script" }));
    expect(neonTubeM(latin)).toBe(neonTubeM({ ...latin, font: "ruqaa" }));
  });
});

describe("a neon's second colour (CON-264)", () => {
  const neon = (q: string) => { const p = pieceFromQuery("neon", new URLSearchParams(q)); if (p.kind !== "neon") throw new Error("not a neon"); return p; };

  it("goes into the link and comes back", () => {
    const p = neon("text=Bonne%0Anuit&color=pink&c2=white");
    expect(neonSecondColor(p)).toBe("white");
    expect(new URLSearchParams(pieceToQuery(p)).get("c2")).toBe("white");
    expect(neon(pieceToQuery(p))).toEqual(p);
    expect(neonSecondColor(neon("text=Bonne%0Anuit&color=pink&c2=12abef"))).toBe("#12abef");
  });

  it("is left out of an old link, and of a sign that cannot have one", () => {
    expect("color2" in neon("text=Bonne%0Anuit&color=pink")).toBe(false);
    for (const q of ["text=salam&color=pink&c2=white", "text=a%0Ab&color=pink&c2=pink", "text=a%0Ab&color=rgb&c2=white", "text=a%0Ab&color=pink&c2=nope"]) {
      const p = neon(q);
      expect(neonSecondColor(p)).toBeUndefined();
      expect(new URLSearchParams(pieceToQuery(p)).has("c2")).toBe(false);
    }
  });
});

describe("a shape beside a neon's words (CON-266)", () => {
  const neon = (q: string) => { const p = pieceFromQuery("neon", new URLSearchParams(q)); if (p.kind !== "neon") throw new Error("not a neon"); return p; };

  it("goes into the link with where it sits, and comes back", () => {
    const after = neon("text=love&icon=heart");
    expect(neonIcon(after)).toBe("heart");
    expect(new URLSearchParams(pieceToQuery(after)).has("ia")).toBe(false);
    const before = neon("text=love&icon=star&ia=start");
    expect(before.iconAt).toBe("start");
    expect(neon(pieceToQuery(before))).toEqual(before);
  });

  it("is left out of an old link, of an unknown shape, and of a drawing", () => {
    expect("icon" in neon("text=love")).toBe(false);
    expect("icon" in neon("text=love&icon=skull")).toBe(false);
    expect("iconAt" in neon("text=love&ia=start")).toBe(false);
    expect(neonIcon({ ...neon("text=love&icon=heart"), image: "photo:abc" })).toBeUndefined();
  });

  it("takes room in the width, so the words get a little less height", () => {
    expect(neonHeight(neon("text=love&w=100&icon=heart"))).toBeLessThan(neonHeight(neon("text=love&w=100")));
  });

  it("always adds its outline to the tube: a shape never makes a sign cheaper", () => {
    for (const q of ["text=love&w=100", "text=salam&w=60", "text=Bonne%0Anuit&w=80", "text=hello%20world&w=150"]) {
      const plain = neon(q);
      for (const icon of ["heart", "moon", "star", "bolt", "crescent"]) expect(neonTubeM(neon(`${q}&icon=${icon}`))).toBeGreaterThan(neonTubeM(plain));
    }
  });
});

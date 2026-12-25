import { describe, expect, it } from "vitest";
import { ARTWORKS, type ArtSpec, artworkName, cropBox, matOf, neonHeight, neonIcon, neonSecondColor, neonTubeM, pieceFromQuery, pieceToQuery } from "./pieces";

const INTERYA = [["script", 384, 128], ["signature", 279, 98], ["loop", 257, 122], ["romance", 271, 100], ["retro", 235, 112], ["natural", 333, 111], ["sans", 305, 90], ["serif", 282, 88]] as const;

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

  it("follows the words, so they fill the sign in every lettering (CON-275)", () => {
    // the ink of "Interya" at 100 px, measured in the browser: width, height
    for (const [font, w, h] of INTERYA) {
      const H = neonHeight(neon(`text=Interya&font=${font}&w=90`));
      const k = Math.min((90 * 0.94) / w, (H - 90 * 0.06) / h);
      expect((w * k) / (90 * 0.94), font).toBeGreaterThan(0.9);
    }
  });

  it("does not count a blank line, so Enter no longer changes the size (CON-275)", () => {
    for (const t of ["Interya%0A", "%0AInterya", "Interya%0A%0A%20"]) expect(neonHeight(neon(`text=${t}&w=90`))).toBe(neonHeight(neon("text=Interya&w=90")));
  });

  it("keeps the price of every sign as it was: the tube is still reckoned on the rule of thumb", () => {
    for (const [q, m] of [["text=Interya&w=90", 3.822], ["text=salam&w=90", 3.77], ["text=Good%20Vibes&w=90&font=sans", 4.212], ["text=Bonne%0Anuit&w=80", 11.934], ["text=ok&w=90", 2.496]] as const) expect(neonTubeM(neon(q)), q).toBeCloseTo(m, 1);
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

describe("a picture's frame, mat and crop (CON-457)", () => {
  const art = (q: string) => pieceFromQuery("art", new URLSearchParams(q)) as ArtSpec;
  it("keeps every choice through a link", () => {
    for (const q of ["frame=oak&edge=wide&mat=1&crop=140.20.80", "frame=walnut&edge=float", "frame=none&crop=300.0.100"]) {
      const p = art(`art=boat&w=80&h=60&${q}`);
      expect(art(pieceToQuery(p))).toEqual(p);
    }
    expect(art("frame=oak&edge=wide&mat=1&crop=140.20.80")).toMatchObject({ edge: "wide", mat: true, zoom: 140, cx: 20, cy: 80 });
  });
  it("leaves a plain piece as it was, so older links and orders do not change", () => {
    for (const k of ["edge", "mat", "zoom", "cx", "cy"]) expect(art("frame=oak&edge=thin&crop=100.50.50")).not.toHaveProperty(k);
  });
  it("drops what cannot be made: no frame has no mount, a floating frame has no mat", () => {
    expect(art("frame=none&edge=wide&mat=1")).not.toHaveProperty("edge");
    expect(art("frame=none&edge=wide&mat=1")).not.toHaveProperty("mat");
    expect(art("frame=oak&edge=float&mat=1")).not.toHaveProperty("mat");
  });
  it("refuses a broken crop and holds a wild one inside its limits", () => {
    expect(art("crop=x.1.2")).not.toHaveProperty("zoom");
    const p = art("crop=999.999.0");
    expect(p.cx).toBe(100);
    expect(p.zoom).toBeLessThan(999);
  });
  it("the part shown has the piece's shape and never leaves the picture", () => {
    for (const picture of [0.5, 1, 1.78]) for (const piece of [0.66, 1, 1.5]) for (const zoom of [100, 170, 300]) for (const at of [0, 50, 100]) {
      const b = cropBox(picture, piece, { zoom, cx: at, cy: at });
      expect((b.w * picture) / b.h).toBeCloseTo(piece, 6);
      expect(Math.min(b.x, b.y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(b.x + b.w, b.y + b.h)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it("the mat grows with the piece, between 4 and 10 cm", () => {
    expect(matOf({ width: 80, height: 60 })).toBe(0);
    expect(matOf({ mat: true, width: 20, height: 30 })).toBe(4);
    expect(matOf({ mat: true, width: 200, height: 150 })).toBe(10);
  });
});

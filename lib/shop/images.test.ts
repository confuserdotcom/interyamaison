import { describe, expect, it } from "vitest";
import { imageToLine, lineToImage } from "@/lib/admin/productForm";
import { type Img, type Product, SEED_PRODUCTS } from "./catalog";
import { checkImages, hashedName, imgShows, imgSource, isIllustration, readPictureName, readProposal, showsLabel, showsToText, textToShows } from "./images";

const SHA = "a".repeat(64);
const oak = SEED_PRODUCTS.find((p) => p.slug === "tasseaux-chene")!;
const size = oak.variants[0].id;
const pic = (x: Partial<Img> = {}): Img => ({ src: "https://x/a.jpg", w: 1200, h: 1500, alt: { fr: "Panneau", en: "Panel" }, ...x });
const withImages = (images: Img[]): Product => ({ ...oak, images });

describe("reading a picture", () => {
  it("reads the old single finish as shows", () => {
    expect(imgShows({ finish: "oak" })).toEqual({ finish: "oak" });
    expect(imgShows({ shows: { finish: "walnut" }, finish: "oak" })).toEqual({ finish: "walnut" });
    expect(imgShows({})).toEqual({});
  });
  it("guesses the source of an old record from its shot", () => {
    expect(imgSource({ shot: "room" })).toBe("ai");
    expect(imgSource({})).toBe("photo");
    expect(imgSource({ shot: "room", source: "photo" })).toBe("photo");
    expect(isIllustration({ source: "render" })).toBe(true);
    expect(isIllustration({ source: "standin" })).toBe(false);
  });
});

describe("checkImages", () => {
  it("passes every seed product", () => {
    for (const p of SEED_PRODUCTS) expect(checkImages(p), p.slug).toEqual([]);
  });
  it("passes choices the product offers", () => {
    expect(checkImages(withImages([pic({ shot: "packshot", shows: { finish: "oak", size } })]))).toEqual([]);
  });
  it("flags a group or value the product does not offer", () => {
    expect(checkImages(withImages([pic({ shows: { colour: "red" } })]))[0]).toMatch(/« colour » n’existe pas/);
    expect(checkImages(withImages([pic({ shows: { finish: "teak" } })]))[0]).toMatch(/finish = teak/);
  });
  it("flags an illustration whose alt text hides it, in either language", () => {
    expect(checkImages(withImages([pic({ source: "ai" })]))[0]).toMatch(/illustration/);
    expect(checkImages(withImages([pic({ source: "render", alt: { fr: "Panneau (illustration)", en: "Panel" } })]))).toHaveLength(1);
    expect(checkImages(withImages([pic({ source: "render", alt: { fr: "Panneau (visuel d’illustration)", en: "Panel (illustration)" } })]))).toEqual([]);
  });
  it("flags a bad hash, size or source", () => {
    expect(checkImages(withImages([pic({ sha256: "abc" })]))[0]).toMatch(/sha256/);
    expect(checkImages(withImages([pic({ bytes: -1 })]))[0]).toMatch(/octets/);
    expect(checkImages(withImages([pic({ source: "scan" as never })]))[0]).toMatch(/origine/);
  });
  it("flags two pictures of the same shot showing the same choices, in any key order", () => {
    const a = pic({ shot: "room", shows: { finish: "oak", size } });
    const b = pic({ src: "https://x/b.jpg", shot: "room", shows: { size, finish: "oak" } });
    expect(checkImages(withImages([a, b]))).toHaveLength(1);
    expect(checkImages(withImages([a, { ...b, shows: { finish: "walnut", size } }]))).toEqual([]);
    expect(checkImages(withImages([pic(), pic({ src: "https://x/b.jpg" })]))).toEqual([]);
  });
});

describe("file names", () => {
  it("names a file by its shot and hash", () => {
    expect(hashedName("room", "0123456789abcdef".repeat(4), "png")).toBe("room-0123456789ab.png");
    expect(() => hashedName("room", "xyz", "png")).toThrow();
    expect(() => hashedName("../room", SHA, "png")).toThrow();
    expect(() => hashedName("room", SHA, "gif")).toThrow();
  });
  it("reads hashed and legacy names", () => {
    expect(readPictureName("room-0123456789ab.png")).toEqual({ shot: "room", hash: "0123456789ab" });
    expect(readPictureName("packshot-oak.jpg")).toEqual({ shot: "packshot", finish: "oak" });
    expect(readPictureName("macro.jpg")).toEqual({ shot: "macro" });
    expect(readPictureName("notes.json")).toBeNull();
    expect(readPictureName("../x.jpg")).toBeNull();
  });
});

describe("readProposal", () => {
  const ok = { shot: "room", shows: { finish: "oak" }, source: "render", sha256: SHA, bytes: 10, w: 2400, h: 1350 };
  it("accepts a well-formed proposal and drops unknown fields", () => {
    expect(readProposal({ ...ok, extra: 1 })).toEqual({ ok: true, value: ok });
    expect(readProposal({ ...ok, from: "blender 1.2" })).toMatchObject({ ok: true, value: { from: "blender 1.2" } });
  });
  it("refuses each malformed field", () => {
    for (const bad of [{ shot: "selfie" }, { shows: ["oak"] }, { shows: { finish: "a b" } }, { source: "scan" }, { sha256: "AB" }, { bytes: 0 }, { w: 1.5 }, { from: "x".repeat(201) }])
      expect(readProposal({ ...ok, ...bad }).ok, JSON.stringify(bad)).toBe(false);
    expect(readProposal(null).ok).toBe(false);
  });
});

describe("shows as text", () => {
  it("round-trips and labels", () => {
    const shows = { finish: "oak", size };
    expect(textToShows(showsToText(shows))).toEqual(shows);
    expect(textToShows("")).toEqual({});
    expect(textToShows("finish")).toBeNull();
    expect(textToShows("a=b=c")).toBeNull();
    expect(showsLabel(oak, { finish: "walnut" }, "en")).toBe("Walnut");
    expect(showsLabel(oak, { finish: "walnut" }, "fr")).toBe("Noyer");
  });
});

describe("a picture as a line of the Photos field", () => {
  it("round-trips every field", () => {
    const img = pic({ shot: "room", shows: { finish: "oak", size }, source: "render", sha256: SHA, bytes: 123, alt: { fr: "Panneau (illustration)", en: "Panel (illustration)" } });
    expect(lineToImage(imageToLine(img), "Atlas")).toEqual(img);
  });
  it("writes no trailing empty columns", () => {
    expect(imageToLine(pic())).toBe("https://x/a.jpg | 1200 | 1500 | Panneau | Panel");
  });
  it("reads an older line whose 7th column is a bare finish", () => {
    expect(lineToImage("https://x/a.jpg | 1200 | 1500 | A | B | packshot | oak", "Atlas")).toMatchObject({ shows: { finish: "oak" } });
  });
  it("says what is wrong with a bad line", () => {
    expect(lineToImage("https://x/a.jpg | 1 | 1 | A | B | room | finish=oak, size", "Atlas")).toMatch(/finish=chene/);
    expect(lineToImage("https://x/a.jpg | 1 | 1 | A | B | room |  | scan", "Atlas")).toMatch(/origine/);
  });
});

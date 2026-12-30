import { describe, expect, it } from "vitest";
import { imageRow, readImages } from "@/lib/admin/productRows";
import { type Img, type Product } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { checkImages, galleryFor, galleryLabel, hashedName, imgShows, imgSource, isIllustration, imageProblems, readPictureName, readProposal, showsLabel } from "./images";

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

describe("galleryFor: what opens the gallery", () => {
  const room = pic({ src: "room", shot: "room", source: "ambiance" }), whole = pic({ src: "whole", shot: "packshot", source: "ambiance" }), own = pic({ src: "own" });
  const order = (images: Img[]) => galleryFor(images, { size, choices: {} }).images.map((i) => i.src);
  it("never puts an ambiance picture before the atelier's own (CON-453)", () => {
    expect(order([own, room, whole])).toEqual(["own", "room", "whole"]);
  });
  it("opens on the whole piece when every picture is ambiance", () => {
    expect(order([room, whole])).toEqual(["whole", "room"]);
  });
});

describe("galleryLabel: what the gallery caption says (CON-405)", () => {
  it("says AI-generated as soon as one picture is AI, even next to renders and photos", () => {
    expect(galleryLabel([pic({ source: "photo" }), pic({ source: "render" }), pic({ source: "ai" })])).toBe("ai");
    // an old generated record without a source counts as AI
    expect(galleryLabel([pic({ shot: "room" })])).toBe("ai");
  });
  it("keeps the illustrative wording for renders alone: Blender is not AI", () => {
    expect(galleryLabel([pic({ source: "render" }), pic({ source: "standin" })])).toBe("illustration");
  });
  it("says ambiance for ambiance pictures, and still AI when one is AI (CON-453)", () => {
    expect(galleryLabel([pic({ source: "photo" }), pic({ source: "ambiance" })])).toBe("ambiance");
    expect(galleryLabel([pic({ source: "ambiance" }), pic({ source: "ai" })])).toBe("ai");
  });
  it("says nothing for photographs and stand-ins", () => {
    expect(galleryLabel([pic({ source: "photo" }), pic({ source: "standin" }), pic()])).toBeNull();
    expect(galleryLabel([])).toBeNull();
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
  it("labels", () => {
    expect(showsLabel(oak, { finish: "walnut" }, "en")).toBe("Walnut");
    expect(showsLabel(oak, { finish: "walnut" }, "fr")).toBe("Noyer");
  });
});

// CON-170: the Photos field was one line of text per picture; each picture is now a card of fields
describe("a picture as a card of the Photos section", () => {
  const read = (rows: ReturnType<typeof imageRow>[]) => { const list: Record<string, string> = {}; return { images: readImages(rows, "Atlas", (p, m) => { list[p] ??= m; }), list }; };
  it("round-trips every field", () => {
    const img = pic({ shot: "room", shows: { finish: "oak", size }, source: "render", sha256: SHA, bytes: 123, bg: "#efe9df", alt: { fr: "Panneau (illustration)", en: "Panel (illustration)" } });
    expect(read([imageRow(img)])).toEqual({ images: [img], list: {} });
    expect(read([imageRow(pic())]).images).toEqual([pic()]);
  });
  it("reads an older picture's single finish as what it shows", () => {
    expect(read([imageRow(pic({ finish: "oak" }))]).images[0]).toEqual(pic({ shows: { finish: "oak" } }));
  });
  it("names the product when the alt text is empty, and the French one in English", () => {
    expect(read([{ ...imageRow(pic()), fr: "", en: "" }]).images[0].alt).toEqual({ fr: "Atlas", en: "Atlas" });
    expect(read([{ ...imageRow(pic()), en: "" }]).images[0].alt).toEqual({ fr: "Panneau", en: "Panneau" });
  });
  it("says what is wrong, on the card that has it", () => {
    const ok = imageRow(pic());
    expect(read([ok, { ...ok, src: "a.jpg" }]).list).toEqual({ "images.1": expect.stringMatching(/https/) });
    expect(read([{ ...ok, shows: [{ k: "finish", v: "" }] }]).list["images.0.shows"]).toBe("Choisissez une valeur.");
    expect(read([{ ...ok, shows: [{ k: "finish", v: "oak" }, { k: "finish", v: "walnut" }] }]).list["images.0.shows"]).toMatch(/une fois/);
    expect(read([{ ...ok, source: "scan" }]).list["images.0"]).toMatch(/Origine/);
    // a choice not picked at all is a line left blank, not a fault
    expect(read([{ ...ok, shows: [{ k: "", v: "" }] }])).toEqual({ images: [pic()], list: {} });
  });
  it("places each check on its picture", () => {
    expect(imageProblems(withImages([pic(), pic({ shows: { finish: "teak" } })]))).toEqual([{ at: 1, text: expect.stringMatching(/^Photo 2 : .*finish = teak/) }]);
  });
});

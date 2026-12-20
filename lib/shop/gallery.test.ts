import { describe, expect, test } from "vitest";
import { type Img } from "./catalog";
import { SEED_PRODUCTS } from "./seed";
import { coverage } from "./coverage";
import { TEST_RENDERS } from "./testRenders";
import { BG, PLACEHOLDER, checkImages, galleryFor, matchesConfiguration, withPlaceholder } from "./images";
import type { Configuration } from "./rules";

const T = { fr: "x", en: "x" };
const pic = (src: string, shows?: Record<string, string>, shot?: string): Img => ({ src, w: 4, h: 5, alt: T, ...(shot ? { shot } : {}), ...(shows ? { shows } : {}) });
const at = (size: string, finish?: string, choices: Record<string, string> = {}): Configuration => ({ size, finish, choices });
const srcs = (r: { images: Img[] }) => r.images.map((i) => i.src);

describe("matchesConfiguration", () => {
  test("every value shown must be the one chosen; a picture showing nothing matches all", () => {
    expect(matchesConfiguration(pic("a", { finish: "warm", size: "80" }), at("80", "warm"))).toBe(true);
    expect(matchesConfiguration(pic("a", { finish: "warm", size: "80" }), at("60", "warm"))).toBe(false);
    expect(matchesConfiguration(pic("a", { frame: "oak" }), at("60", "warm", { frame: "oak" }))).toBe(true);
    expect(matchesConfiguration(pic("a"), at("60"))).toBe(true);
  });
  test("the older single finish field still counts", () => {
    expect(matchesConfiguration({ finish: "warm" }, at("60", "neutral"))).toBe(false);
  });
});

describe("galleryFor", () => {
  const stock = [pic("s1"), pic("s2")];
  test("pictures that show no choice: all of them, in order, exact", () => {
    expect(galleryFor(stock, at("60", "warm"))).toEqual({ images: stock, exact: true });
  });

  test("a picture of another configuration is never shown", () => {
    const imgs = [pic("pw", { finish: "warm" }, "packshot"), pic("pn", { finish: "neutral" }, "packshot"), ...stock];
    expect(srcs(galleryFor(imgs, at("60", "neutral")))).toEqual(["pn", "s1", "s2"]);
  });

  test("the packshot of the configuration opens the gallery", () => {
    const imgs = [...stock, pic("a", { finish: "warm" }, "angle"), pic("p", { finish: "warm" }, "packshot")];
    expect(srcs(galleryFor(imgs, at("60", "warm")))).toEqual(["p", "s1", "s2", "a"]);
  });

  test("of two matching pictures of one shot, the one naming more choices wins", () => {
    const imgs = [pic("room-any", { finish: "warm" }, "room"), pic("room-80", { finish: "warm", size: "80" }, "room")];
    expect(srcs(galleryFor(imgs, at("80", "warm")))).toEqual(["room-80"]);
    expect(srcs(galleryFor(imgs, at("60", "warm")))).toEqual(["room-any"]);
  });

  test("ties go to the admin's order", () => {
    const imgs = [pic("first", { finish: "warm" }, "angle"), pic("second", { size: "60" }, "angle")];
    expect(srcs(galleryFor(imgs, at("60", "warm")))).toEqual(["first"]);
  });

  test("no picture of this choice: the others that match, and exact is false", () => {
    const imgs = [pic("pw", { finish: "warm" }, "packshot"), ...stock];
    expect(galleryFor(imgs, at("60", "neutral"))).toEqual({ images: stock, exact: false });
  });

  test("every picture shows another choice: nothing, and the page shows its placeholder", () => {
    expect(galleryFor([pic("pw", { finish: "warm" }, "packshot")], at("60", "neutral"))).toEqual({ images: [], exact: false });
  });
});

describe("checkImages: placeholder colour", () => {
  test("bg is #rrggbb or absent", () => {
    const p = { variants: [{ id: "60", label: T, price: 1, dims: T }] };
    expect(checkImages({ ...p, images: [{ ...pic("a"), bg: "#a1b2c3" }] })).toEqual([]);
    expect(checkImages({ ...p, images: [{ ...pic("a"), bg: "red" }] })[0]).toMatch(/couleur de fond/);
  });
});

describe("placeholder", () => {
  test("a product without pictures shows the placeholder, one with pictures keeps them", () => {
    expect(withPlaceholder([])).toEqual([PLACEHOLDER]);
    expect(withPlaceholder(undefined)).toEqual([PLACEHOLDER]);
    const one = [{ src: "/a.jpg", w: 1, h: 1, alt: { fr: "a", en: "a" } }];
    expect(withPlaceholder(one)).toBe(one);
  });
  test("the placeholder is a 4:5 picture with its colour and words in both languages", () => {
    expect(PLACEHOLDER.w / PLACEHOLDER.h).toBe(0.8);
    expect(BG.test(PLACEHOLDER.bg!)).toBe(true);
    expect(PLACEHOLDER.alt.fr && PLACEHOLDER.alt.en).toBeTruthy();
  });
});

describe("test renders of the test catalogue (CON-166, ADR 0015)", () => {
  const lune = SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!;
  test("Lune's test pictures pass the picture checks and miss only the known shots", () => {
    expect(TEST_RENDERS["miroir-rond-led"]?.length).toBeGreaterThan(0);
    expect(checkImages(lune)).toEqual([]);
    // still to come (CON-179): the straight-on packshot of every look, and the 100 cm room shots.
    // Anything else missing is a regression.
    const missing = coverage(lune).needs.map((n) => `${n.shot} ${n.shows.size} ${n.shows.finish}`).sort();
    const sizes = ["100", "60", "80"], tones = ["neutral", "warm"];
    const known = [
      ...sizes.flatMap((s) => tones.map((t) => `packshot ${s} ${t}`)),
      ...tones.map((t) => `room 100 ${t}`),
    ].sort();
    expect(missing).toEqual(known);
  });
  test("every test render is labelled as an illustration and a test render, in both languages, and has its colour", () => {
    for (const im of Object.values(TEST_RENDERS).flat()) {
      expect(im.alt.fr).toMatch(/illustration.*rendu de test/);
      expect(im.alt.en).toMatch(/illustration.*test render/);
      expect(BG.test(im.bg ?? "")).toBe(true);
      expect(im.src).toMatch(/^\/catalog\/test-renders\/[a-z0-9-]+\/[a-z]+-[0-9a-f]{12}\.jpg$/);
    }
  });
  test("for each finish the gallery leads with that finish's packshot", () => {
    for (const f of lune.finishes!) {
      const g = galleryFor(lune.images, at("80", f.id, { antifog: "no" }));
      expect(g.exact).toBe(true);
      expect(g.images[0].shows).toEqual({ finish: f.id });
      expect(g.images.every((im) => !im.shows?.finish || im.shows.finish === f.id)).toBe(true);
      expect(g.images.every((im) => !im.shows?.size || im.shows.size === "80")).toBe(true);
    }
  });
});

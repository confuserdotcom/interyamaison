import { describe, expect, it } from "vitest";
import { caption, captionFor, galleryCopy, galleryUrl } from "./words";

const PATH = "0f8fad5b-d9cb-469f-a165-70867728950e.webp";

describe("galleryUrl", () => {
  it("points at the public gallery bucket", () => {
    expect(galleryUrl("https://x.supabase.co/", PATH)).toBe(`https://x.supabase.co/storage/v1/object/public/gallery/${PATH}`);
  });
  it("refuses anything that is not one of our copies", () => {
    for (const p of ["../work/a.webp", `${PATH}?x=1`, "a.jpg", "", `x/${PATH}`]) expect(galleryUrl("https://x.supabase.co", p)).toBeNull();
  });
});

describe("caption", () => {
  it("trims and keeps one line", () => expect(caption("  Miroir\n arche  ")).toBe("Miroir arche"));
  it("stops at 140 characters", () => expect(caption("a".repeat(200))?.length).toBe(140));
  it("is none when empty or not text", () => {
    expect(caption("   ")).toBeNull();
    expect(caption(null)).toBeNull();
    expect(caption(3)).toBeNull();
  });
});

describe("captionFor", () => {
  it("prefers the visitor's language, then the other", () => {
    expect(captionFor({ fr: "Miroir", en: "Mirror" }, "en")).toBe("Mirror");
    expect(captionFor({ fr: "Miroir", en: null }, "en")).toBe("Miroir");
    expect(captionFor({ fr: null, en: "Mirror" }, "fr")).toBe("Mirror");
    expect(captionFor({ fr: null, en: null }, "fr")).toBeNull();
  });
});

it("has the same words in both languages", () => {
  expect(Object.keys(galleryCopy.en).sort()).toEqual(Object.keys(galleryCopy.fr).sort());
});

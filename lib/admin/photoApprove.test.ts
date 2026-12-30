import { describe, expect, it } from "vitest";
import { checkImages, galleryFor } from "@/lib/shop/images";
import type { Configuration } from "@/lib/shop/rules";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { approvedImage, isOwnPhotoUrl, isShot, withApproved } from "./photoApprove";

const SB = "https://abc.supabase.co";
const p = SEED_PRODUCTS.find((x) => x.slug === "miroir-organique-laiton")!;

describe("photo approval", () => {
  it("accepts only the product's own folder in the products bucket", () => {
    expect(isOwnPhotoUrl(`${SB}/storage/v1/object/public/products/${p.slug}/packshot.jpg`, SB, p.slug)).toBe(true);
    expect(isOwnPhotoUrl(`${SB}/storage/v1/object/public/products/other/packshot.jpg`, SB, p.slug)).toBe(false);
    expect(isOwnPhotoUrl(`https://evil.example/storage/v1/object/public/products/${p.slug}/packshot.jpg`, SB, p.slug)).toBe(false);
    expect(isOwnPhotoUrl(`${SB}/storage/v1/object/public/products/${p.slug}/../x.jpg`, SB, p.slug)).toBe(false);
    expect(isOwnPhotoUrl(`${SB}/storage/v1/object/public/products/${p.slug}/a.jpg`, undefined, p.slug)).toBe(false);
  });
  it("labels the image as an illustration, with the finish", () => {
    const img = approvedImage(p, "u", 896, 1152, "packshot", { finish: "black" });
    expect(img.alt.fr).toContain("Noir");
    expect(img).toMatchObject({ shot: "packshot", shows: { finish: "black" }, source: "ai", w: 896 });
    // a photograph brought in by a batch is not called an illustration
    expect(approvedImage(p, "u", 1, 1, "angle", {}, { source: "photo" }).alt.fr).not.toContain("illustration");
  });
  it("names AI in the alt text of an AI picture, in fr and en, so a screen reader hears it too (CON-416)", () => {
    const img = approvedImage(p, "u", 1, 1, "packshot", { finish: "black" });
    expect(img.alt.fr).toMatch(/, de face \(illustration générée par IA\)$/);
    expect(img.alt.en).toMatch(/, front view \(AI-generated illustration\)$/);
  });
  it("keeps a Blender render an illustration without saying AI", () => {
    const img = approvedImage(p, "u", 1, 1, "packshot", {}, { source: "render" });
    expect(img.alt.fr).toMatch(/\(visuel d’illustration\)$/);
    expect(img.alt.en).toMatch(/\(illustration\)$/);
    expect(`${img.alt.fr} ${img.alt.en}`).not.toMatch(/\bIA\b|\bAI\b/);
  });
  it("still passes the illustration check of ADR 0013", () => {
    const ai = approvedImage(p, "u", 1, 1, "packshot");
    expect(checkImages({ ...p, images: [ai] }).filter((m) => m.includes("illustration"))).toEqual([]);
  });
  it("puts a new main packshot first and replaces the same shot", () => {
    const a = approvedImage(p, "u1", 1, 1, "packshot");
    const b = approvedImage(p, "u2", 1, 1, "packshot");
    const once = withApproved(p.images, a);
    expect(once[0].src).toBe("u1");
    const twice = withApproved(once, b);
    expect(twice.filter((i) => i.shot === "packshot" && i.source !== "ambiance")).toHaveLength(1);
    expect(twice[0].src).toBe("u2");
  });
  it("keeps ambiance pictures last and apart from the atelier's of the same shot (CON-453)", () => {
    const amb = (src: string) => approvedImage(p, src, 1, 1, "packshot", {}, { source: "ambiance" });
    const own = approvedImage(p, "own", 1, 1, "packshot", {}, { source: "photo" });
    const r = withApproved(withApproved([own], amb("a1")), approvedImage(p, "room", 1, 1, "room", {}, { source: "photo" }));
    expect(r.map((i) => i.src)).toEqual(["own", "room", "a1"]);
    expect(withApproved(r, amb("a2")).map((i) => i.src)).toEqual(["own", "room", "a2"]);
    expect(checkImages({ ...p, images: r })).toEqual([]);
    expect(galleryFor(r, { size: p.variants[0].id, choices: {} } as Configuration).images.map((i) => i.src)).toEqual(["own", "room", "a1"]);
    expect(amb("a").alt.fr).toMatch(/\(image d’ambiance\)$/);
    expect(amb("a").alt.en).toMatch(/\(ambiance picture\)$/);
  });
  it("adds other shots at the end of the atelier's own pictures", () => {
    const r = withApproved(p.images, approvedImage(p, "room", 1, 1, "room"));
    expect(r.filter((i) => i.source !== "ambiance").at(-1)?.src).toBe("room");
    expect(r).toHaveLength(p.images.length + 1);
  });
});

describe("isShot", () => {
  it("knows the six shots and nothing else", () => {
    for (const s of ["packshot", "angle", "profile", "macro", "room", "scale"]) expect(isShot(s)).toBe(true);
    for (const s of ["", "toString", "__proto__", "hero", "PACKSHOT"]) expect(isShot(s)).toBe(false);
  });
});

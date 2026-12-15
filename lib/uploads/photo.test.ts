import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { photoPath, photoRef } from "./photo";
import { stripPhoto } from "./strip";

const PATH = "2026-12-15/0b6f6a4e-3c2d-4a1b-9e8f-7a6b5c4d3e2f.jpg";
const LEGACY = `https://abcd.supabase.co/storage/v1/object/public/uploads/${PATH}`;

describe("client photo addresses (CON-209)", () => {
  it("reads today's address and the old public one", () => {
    expect(photoPath(`/api/photo/${PATH}`)).toBe(PATH);
    expect(photoPath(LEGACY)).toBe(PATH);
    expect(photoRef(LEGACY)).toBe(`/api/photo/${PATH}`);
  });
  it("refuses anything else", () => {
    for (const bad of [
      null, "", "session", "/photos/hero.jpg", `/api/photo/../secret/${PATH}`,
      "https://abcd.supabase.co/storage/v1/object/public/products/2026-12-15/x.jpg",
      `https://evil.example/storage/v1/object/public/uploads/${PATH}`,
      "/api/photo/2026-12-15/not-a-uuid.jpg",
    ]) expect(photoPath(bad)).toBeNull();
  });
});

describe("stripPhoto", () => {
  it("drops the location and every other metadata block", async () => {
    const withGps = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#c84" } })
      .jpeg()
      .withExif({ IFD0: { Make: "PhoneCo", Model: "X1" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "34/1 41/1 0/1" } })
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined();
    const out = await stripPhoto(withGps, "image/jpeg");
    const meta = await sharp(out).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.format).toBe("jpeg");
    expect(out.includes(Buffer.from("PhoneCo"))).toBe(false);
  });
  it("keeps png as png", async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 4, background: "#fff0" } }).png().toBuffer();
    expect((await sharp(await stripPhoto(png, "image/png")).metadata()).format).toBe("png");
  });
});

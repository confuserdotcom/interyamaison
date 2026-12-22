import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/privileged/gallery", () => ({ putPublicPhoto: vi.fn() }));
vi.mock("@/lib/server/privileged/workFiles", () => ({ readWorkFile: vi.fn() }));

import { reviewPhotoUrl } from "./reviewPhoto";
import { REVIEW_PHOTO_MAX, cleanReviewPhoto } from "./reviewPhotoClean";

const asFile = (b: Buffer | Uint8Array, size = b.length) => ({ size, arrayBuffer: async () => new Uint8Array(b).buffer });

describe("a review photo (CON-387)", () => {
  it("comes out as WebP, at most 1600 px, with no location or phone name", async () => {
    const big = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#c84" } })
      .jpeg()
      .withExif({ IFD0: { Make: "PhoneCo", Model: "X1" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "34/1 41/1 0/1" } })
      .toBuffer();
    expect((await sharp(big).metadata()).exif).toBeDefined();
    const out = await cleanReviewPhoto(asFile(big));
    if (typeof out === "string") throw new Error(out);
    const meta = await sharp(out.body).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect([out.width, out.height]).toEqual([1600, 1067]);
    expect(out.body.includes(Buffer.from("PhoneCo"))).toBe(false);
  });

  it("takes PNG and WebP too", async () => {
    for (const fmt of ["png", "webp"] as const) {
      const b = await sharp({ create: { width: 10, height: 20, channels: 3, background: "#fff" } })[fmt]().toBuffer();
      const out = await cleanReviewPhoto(asFile(b));
      expect(typeof out === "string" ? out : [out.width, out.height]).toEqual([10, 20]);
    }
  });

  it("says none when nothing was sent, and refuses what is not a photo or is too big", async () => {
    expect(await cleanReviewPhoto(null)).toBe("none");
    expect(await cleanReviewPhoto(asFile(Buffer.alloc(0)))).toBe("none");
    expect(await cleanReviewPhoto(asFile(Buffer.from("%PDF-1.7 not a photo")))).toBe("bad");
    expect(await cleanReviewPhoto(asFile(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")))).toBe("bad");
    // a JPEG header with nothing readable behind it
    expect(await cleanReviewPhoto(asFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])))).toBe("bad");
    expect(await cleanReviewPhoto(asFile(Buffer.from([0xff, 0xd8, 0xff]), REVIEW_PHOTO_MAX + 1))).toBe("bad");
  });
});

describe("a review photo's public address", () => {
  it("points into the public bucket, for our names only", () => {
    const name = "0b6f6a4e-3c2d-4a1b-9e8f-7a6b5c4d3e2f.webp";
    expect(reviewPhotoUrl(name, "http://127.0.0.1:54321/")).toBe(`http://127.0.0.1:54321/storage/v1/object/public/review-photos-public/${name}`);
    for (const bad of [null, "", "../x.webp", `${name}/..`, "0b6f6a4e.jpg"]) expect(reviewPhotoUrl(bad, "http://x")).toBeNull();
    expect(reviewPhotoUrl(name, "")).toBeNull();
  });
});

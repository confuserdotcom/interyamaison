import { describe, expect, test } from "vitest";
import { WARM_WIDTHS, warmUrls } from "./warmPhoto";

describe("warmUrls (CON-379)", () => {
  const photo = "https://abc.supabase.co/storage/v1/object/public/products/miroir/photo-1a2b.webp";

  test("one address per phone and desktop width, at Pic's quality", () => {
    const u = warmUrls(photo, "https://site.test");
    expect(WARM_WIDTHS).toEqual([390, 640, 828, 1080, 1440, 1920]);
    expect(u).toHaveLength(6);
    expect(u[0]).toBe(`https://site.test/_next/image?url=${encodeURIComponent(photo)}&w=390&q=78`);
  });

  test("nothing for a photo the optimizer never serves (SVG, another host)", () => {
    expect(warmUrls("/logo.svg")).toEqual([]);
    expect(warmUrls("https://example.com/a.jpg")).toEqual([]);
  });
});

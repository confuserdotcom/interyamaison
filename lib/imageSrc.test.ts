import { describe, expect, it } from "vitest";
import { optimizedUrl, skipOptimizer } from "./imageSrc";

describe("skipOptimizer", () => {
  it("optimizes local paths", () => expect(skipOptimizer("/photos/a.jpg")).toBe(false));
  it("optimizes the Supabase public bucket", () => expect(skipOptimizer("https://abc.supabase.co/storage/v1/object/public/p/a.jpg")).toBe(false));
  it("skips other https hosts", () => expect(skipOptimizer("https://example.com/a.jpg")).toBe(true));
  it("skips Supabase paths outside the public bucket", () => expect(skipOptimizer("https://abc.supabase.co/storage/v1/object/sign/p/a.jpg")).toBe(true));
  it("skips look-alike hosts", () => expect(skipOptimizer("https://supabase.co.evil.com/storage/v1/object/public/a.jpg")).toBe(true));
  it("skips protocol-relative and http URLs", () => {
    expect(skipOptimizer("//abc.supabase.co/storage/v1/object/public/a.jpg")).toBe(true);
    expect(skipOptimizer("http://abc.supabase.co/storage/v1/object/public/a.jpg")).toBe(true);
  });
  it("never optimizes SVG", () => expect(skipOptimizer("/catalog/x.svg")).toBe(true));
});

describe("optimizedUrl", () => {
  it("the smallest offered width that covers the picture at the screen's density", () => {
    expect(optimizedUrl("/catalog/a.jpg", 390, 3)).toBe("/_next/image?url=%2Fcatalog%2Fa.jpg&w=1440&q=78");
    expect(optimizedUrl("/catalog/a.jpg", 749, 1)).toBe("/_next/image?url=%2Fcatalog%2Fa.jpg&w=828&q=78");
    expect(optimizedUrl("/catalog/a.jpg", 80, 2)).toBe("/_next/image?url=%2Fcatalog%2Fa.jpg&w=256&q=78");
  });
  it("past the largest width, the largest", () => {
    expect(optimizedUrl("/a.jpg", 2000, 2)).toContain("&w=2400&");
  });
  it("a picture the optimizer skips is fetched as it is", () => {
    expect(optimizedUrl("/catalog/placeholder.svg", 600, 2)).toBe("/catalog/placeholder.svg");
  });
});

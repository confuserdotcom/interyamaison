import { describe, expect, it } from "vitest";
import { skipOptimizer } from "./imageSrc";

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

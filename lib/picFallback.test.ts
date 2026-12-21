import { describe, expect, it } from "vitest";
import { PIC_FALLBACK, originalOf } from "./picFallback";

const page = "https://interya.ma/fr/catalogue";

describe("originalOf (CON-395)", () => {
  it("finds the site's own file behind the optimizer", () => {
    expect(originalOf("/_next/image?url=%2Fphotos%2Fmiroir.jpg&w=828&q=78", page)).toBe("/photos/miroir.jpg");
    expect(originalOf("https://interya.ma/_next/image?url=%2Fcatalog%2Fa.webp&w=1080&q=78", page)).toBe("/catalog/a.webp");
  });
  it("finds a Supabase photo", () => {
    const src = "https://x.supabase.co/storage/v1/object/public/products/a.jpg";
    expect(originalOf(`/_next/image?url=${encodeURIComponent(src)}&w=640&q=78`, page)).toBe(src);
  });
  it("leaves anything that isn't an optimizer URL", () => {
    expect(originalOf("/photos/miroir.jpg", page)).toBeNull();
    expect(originalOf("/_next/image?w=640", page)).toBeNull();
    expect(originalOf("", page)).toBe(null);
  });
  it("never hands back a script or another site's protocol-relative URL", () => {
    expect(originalOf(`/_next/image?url=${encodeURIComponent("javascript:alert(1)")}&w=640`, page)).toBeNull();
    expect(originalOf(`/_next/image?url=${encodeURIComponent("//evil.test/a.jpg")}&w=640`, page)).toBeNull();
    expect(originalOf(`/_next/image?url=${encodeURIComponent("data:image/png;base64,AA")}&w=640`, page)).toBeNull();
  });
});

describe("PIC_FALLBACK script", () => {
  // a tiny stand-in for the document: one listener, images as plain objects
  const run = () => {
    let onError: (e: { target: unknown }) => void = () => {};
    const document = { addEventListener: (_: string, f: typeof onError) => { onError = f; } };
    new Function("document", "location", PIC_FALLBACK)(document, { href: page });
    return (img: Img) => onError({ target: img });
  };
  type Img = { tagName: string; src: string; currentSrc: string; attrs: Record<string, string>; hasAttribute(n: string): boolean; setAttribute(n: string, v: string): void; removeAttribute(n: string): void };
  const img = (src: string): Img => ({
    tagName: "IMG", src, currentSrc: src, attrs: { srcset: "x 1x", sizes: "100vw" },
    hasAttribute(n) { return n in this.attrs; }, setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; },
  });

  it("switches a failed photo to its original once, dropping srcset", () => {
    const fail = run();
    const i = img("https://interya.ma/_next/image?url=%2Fphotos%2Fa.jpg&w=828&q=78");
    fail(i);
    expect(i.src).toBe("/photos/a.jpg");
    expect(i.attrs).toEqual({ "data-orig": "" });
    // the original fails too: it stays as it is, no loop
    i.src = "https://interya.ma/photos/a.jpg"; i.currentSrc = i.src;
    fail(i);
    expect(i.src).toBe("https://interya.ma/photos/a.jpg");
  });
  it("ignores other elements and plain images", () => {
    const fail = run();
    const plain = img("/photos/a.jpg");
    fail(plain);
    expect(plain.attrs).not.toHaveProperty("data-orig");
    expect(() => fail({ tagName: "SCRIPT" } as unknown as Img)).not.toThrow();
  });
});

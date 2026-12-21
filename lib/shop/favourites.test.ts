import { describe, expect, it } from "vitest";
import { MAX_FAVS, MAX_SEEN, pushSeen, readFavs, readSeen, toggleFav } from "./favourites";

const sable = { slug: "miroir-organique-laiton", name: "Sable" };

describe("favourites kept on the phone (CON-389)", () => {
  it("a heart adds a piece, a second tap takes it away", () => {
    const one = toggleFav([], sable, 1000);
    expect(one).toEqual([{ ...sable, at: 1000 }]);
    expect(toggleFav(one, sable, 2000)).toEqual([]);
  });

  it("the newest favourite comes first, and the list has a ceiling", () => {
    let l: ReturnType<typeof readFavs> = [];
    for (let i = 0; i < MAX_FAVS + 5; i++) l = toggleFav(l, { slug: `p-${i}`, name: `P${i}` }, i);
    expect(l).toHaveLength(MAX_FAVS);
    expect(l[0].slug).toBe(`p-${MAX_FAVS + 4}`);
  });

  it("never reads a price from storage: anything but a slug, a name and a date is dropped", () => {
    const raw = JSON.stringify([{ slug: "miroir-organique-laiton", name: "Sable", at: 5, price: 1, unit: 1, priceC: 100 }]);
    const [f] = readFavs(raw);
    expect(f).toEqual({ slug: "miroir-organique-laiton", name: "Sable", at: 5 });
    expect(Object.keys(f).some((k) => /price|unit|amount|total/i.test(k))).toBe(false);
  });

  it("survives broken or hostile storage", () => {
    expect(readFavs(null)).toEqual([]);
    expect(readFavs("not json")).toEqual([]);
    expect(readFavs(JSON.stringify({ slug: "x" }))).toEqual([]);
    expect(readFavs(JSON.stringify([{ slug: "../admin", name: "x", at: 1 }, { slug: "ok-1", name: 7, at: 1 }, { slug: "ok-2", name: "N", at: "x" }]))).toEqual([{ slug: "ok-2", name: "N", at: 0 }]);
    expect(readFavs(JSON.stringify([{ slug: "a", name: "A".repeat(500), at: 1 }]))[0].name).toHaveLength(120);
  });

  it("recently seen: newest first, one entry per piece, a ceiling, the photo only from our own files", () => {
    const pic = { src: "/photos/a.jpg", w: 4, h: 5 };
    let s = pushSeen([], { slug: "a", name: "A", ...pic }, 1);
    s = pushSeen(s, { slug: "b", name: "B", ...pic }, 2);
    s = pushSeen(s, { slug: "a", name: "A", ...pic }, 3);
    expect(s.map((x) => x.slug)).toEqual(["a", "b"]);
    for (let i = 0; i < MAX_SEEN + 3; i++) s = pushSeen(s, { slug: `s-${i}`, name: "S", ...pic }, 10 + i);
    expect(s).toHaveLength(MAX_SEEN);
    const raw = JSON.stringify([
      { slug: "x", name: "X", src: "javascript:alert(1)", w: 1, h: 1, at: 1 },
      { slug: "y", name: "Y", src: "https://evil.example/a.jpg", w: 1, h: 1, at: 1 },
      { slug: "z", name: "Z", src: "/photos/z.jpg", w: 4, h: 5, at: 1, price: 9 },
      { slug: "s", name: "S", src: "https://abc.supabase.co/storage/v1/object/public/products/s.jpg", w: 4, h: 5, at: 1 },
    ]);
    expect(readSeen(raw).map((x) => x.slug)).toEqual(["z", "s"]);
    expect(Object.keys(readSeen(raw)[0])).not.toContain("price");
  });
});

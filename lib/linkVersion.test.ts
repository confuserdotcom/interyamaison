import { describe, expect, it } from "vitest";
import { LINK_VERSION, linkVersion, toCurrentLink } from "./linkVersion";
import { MIRROR_LINKS, PIECE_LINKS } from "./linkFormat.fixtures";
import { fromQuery, toQuery } from "./mirror";
import { pieceFromQuery, pieceToQuery } from "./shop/pieces";

describe("linkVersion", () => {
  it("reads no v as version 1, today's format", () => {
    expect(linkVersion(new URLSearchParams("r=living"))).toBe(1);
  });
  it("reads a valid v", () => {
    expect(linkVersion(new URLSearchParams("v=1&r=living"))).toBe(1);
    expect(linkVersion(new URLSearchParams("v=3"))).toBe(3);
  });
  it.each(["v=", "v=0", "v=-2", "v=1.5", "v=abc"])("treats a broken %s as version 1", (q) => {
    expect(linkVersion(new URLSearchParams(q))).toBe(1);
  });
  it("is version 1 today", () => {
    expect(LINK_VERSION).toBe(1);
  });
});

describe("toCurrentLink", () => {
  it("drops v so the field parsers never see it", () => {
    const q = toCurrentLink(new URLSearchParams("v=1&r=living&w=80"));
    expect(q.has("v")).toBe(false);
    expect(q.toString()).toBe("r=living&w=80");
  });
  it("does not change the address it was given", () => {
    const original = new URLSearchParams("v=1&r=living");
    toCurrentLink(original);
    expect(original.toString()).toBe("v=1&r=living");
  });
});

describe("old and new addresses open the same piece", () => {
  it.each(MIRROR_LINKS)("mirror %s", (link) => {
    const plain = fromQuery(new URLSearchParams(link));
    expect(fromQuery(new URLSearchParams(`v=1&${link}`))).toEqual(plain);
    // An address from a newer version is still read field by field, not thrown away.
    expect(fromQuery(new URLSearchParams(`${link}&v=9`))).toEqual(plain);
  });

  it.each(PIECE_LINKS)("%s %s", (kind, link) => {
    const plain = pieceFromQuery(kind, new URLSearchParams(link));
    expect(pieceFromQuery(kind, new URLSearchParams(`v=1&${link}`))).toEqual(plain);
  });

  it("writers leave v out while version 1 is the only one", () => {
    for (const link of MIRROR_LINKS) expect(new URLSearchParams(toQuery(fromQuery(new URLSearchParams(link)))).has("v")).toBe(false);
    for (const [kind, link] of PIECE_LINKS) expect(new URLSearchParams(pieceToQuery(pieceFromQuery(kind, new URLSearchParams(link)))).has("v")).toBe(false);
  });
});

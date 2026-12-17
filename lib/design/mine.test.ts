import { describe, expect, it } from "vitest";
import { parseMine, parseOpen, remember, resumeToken, openToken } from "./mine";

const a = "a".repeat(64);
const b = "b".repeat(64);

describe("the designs this browser saved", () => {
  it("reads only valid tokens from storage", () => {
    expect(parseMine(null)).toEqual([]);
    expect(parseMine("not json")).toEqual([]);
    expect(parseMine(JSON.stringify({ a }))).toEqual([]);
    expect(parseMine(JSON.stringify([a, "x", 3, b]))).toEqual([a, b]);
  });

  it("remembers a token once, newest first, and keeps a bounded list", () => {
    expect(remember([a], b)).toEqual([b, a]);
    expect(remember([a, b], b)).toEqual([b, a]);
    const many = Array.from({ length: 30 }, (_, i) => i.toString(16).padStart(64, "0"));
    expect(remember(many, a)).toHaveLength(20);
    expect(remember(many, a)[0]).toBe(a);
  });
});

describe("the link opened in this tab", () => {
  it("reads { token, address } and nothing else", () => {
    expect(parseOpen(JSON.stringify({ token: a, address: "w=80" }))).toEqual({ token: a, address: "w=80" });
    expect(parseOpen(JSON.stringify({ token: "x", address: "w=80" }))).toBeNull();
    expect(parseOpen(JSON.stringify({ token: a }))).toBeNull();
    expect(parseOpen("{")).toBeNull();
    expect(parseOpen(null)).toBeNull();
  });

  it("saves over the opened link only when this browser made it and the studio shows that design", () => {
    const open = { token: a, address: "w=80" };
    expect(resumeToken(open, [a], "w=80")).toBe(a);
    // someone else's link: a new link
    expect(resumeToken(open, [b], "w=80")).toBeNull();
    // the studio shows another design (another product, or edits lost on reload): a new link
    expect(resumeToken(open, [a], "w=90")).toBeNull();
    expect(resumeToken(null, [a], "w=80")).toBeNull();
  });
});

it("openToken: the link that still shows this design, even one somebody else saved (CON-21)", () => {
  const token = "c".repeat(64);
  expect(openToken({ token, address: "w=80" }, "w=80")).toBe(token);
  expect(openToken({ token, address: "w=80" }, "w=90")).toBeNull();
  expect(openToken(null, "w=80")).toBeNull();
});

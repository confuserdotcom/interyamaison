import { describe, expect, it } from "vitest";
import { DEFAULT_UI, UI_COOKIE, isOpen, parseUi, setSection, uiCookie, withLayout, withRail } from "./ui-cookie";

/** what the browser sends back: the value part of the Set-Cookie string */
const roundTrip = (v: Parameters<typeof uiCookie>[0]) => parseUi(uiCookie(v).split(";")[0].slice(UI_COOKIE.length + 1));

describe("adm-ui cookie (ADR 0007)", () => {
  it("falls back to the defaults when there is no cookie", () => {
    expect(parseUi(undefined)).toEqual(DEFAULT_UI);
    expect(parseUi("")).toEqual(DEFAULT_UI);
  });

  it("falls back to the defaults on a broken or hostile value, never throws", () => {
    expect(parseUi("not json")).toEqual(DEFAULT_UI);
    expect(parseUi(encodeURIComponent("[1,2]"))).toEqual(DEFAULT_UI);
    expect(parseUi(encodeURIComponent('{"rail":"yes"}'))).toEqual(DEFAULT_UI);
    expect(parseUi("%E0%A4%A")).toEqual(DEFAULT_UI);
  });

  it("keeps the good parts of an old or partly wrong value", () => {
    const v = parseUi(encodeURIComponent(JSON.stringify({ rail: true, closed: ["stock", 42], views: { clients: "board", orders: "graph" }, extra: 1 })));
    expect(v).toEqual({ rail: true, closed: ["stock"], open: [], views: { clients: "board" } });
  });

  it("round-trips through the Set-Cookie string", () => {
    const v = { rail: true, closed: ["stock", "catalogue"], open: ["atelier"], views: { clients: "cards" as const } };
    expect(roundTrip(v)).toEqual(v);
  });

  it("writes a cookie for /admin only, for one year, Lax", () => {
    const c = uiCookie(DEFAULT_UI);
    expect(c.startsWith(`${UI_COOKIE}=`)).toBe(true);
    expect(c).toContain("Path=/admin");
    expect(c).toContain("Max-Age=31536000");
    expect(c).toContain("SameSite=Lax");
    expect(c.split(";")[0]).not.toMatch(/[\s",;\\]/);
  });

  it("stays small: long or many keys are cut", () => {
    const v = parseUi(encodeURIComponent(JSON.stringify({ closed: Array.from({ length: 200 }, (_, i) => `s${i}`), views: {} })));
    expect(v.closed.length).toBeLessThanOrEqual(20);
    expect(uiCookie(v).length).toBeLessThan(1024);
  });

  it("remembers a group a person opened or folded, over how it starts", () => {
    expect(isOpen(DEFAULT_UI, "stock", false)).toBe(false);
    expect(isOpen(DEFAULT_UI, "atelier", true)).toBe(true);
    const opened = setSection(DEFAULT_UI, "stock", true);
    expect(isOpen(opened, "stock", false)).toBe(true);
    const folded = setSection(opened, "stock", false);
    expect(isOpen(folded, "stock", true)).toBe(false);
    expect(folded).toMatchObject({ open: [], closed: ["stock"] });
    expect(DEFAULT_UI).toMatchObject({ open: [], closed: [] });
  });

  it("sets the rail and a page's layout", () => {
    expect(withRail(DEFAULT_UI, true).rail).toBe(true);
    expect(withLayout(DEFAULT_UI, "clients", "board").views).toEqual({ clients: "board" });
  });
});

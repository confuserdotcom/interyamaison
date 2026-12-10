import { describe, expect, it } from "vitest";
import { LANG_COOKIE, langCookie, parseLang, pickLang } from "./lang";

describe("parseLang", () => {
  it("reads fr and en, and anything else as no choice", () => {
    expect(parseLang("fr")).toBe("fr");
    expect(parseLang("en")).toBe("en");
    for (const v of [undefined, null, "", "EN", "de", "en-US", 3]) expect(parseLang(v)).toBeNull();
  });
});

describe("pickLang (the language a page is drawn in)", () => {
  it("prefers the person's saved choice, so it follows them to a new device", () => {
    expect(pickLang("en", "fr")).toBe("en");
  });
  it("falls back to this device's cookie, then French", () => {
    expect(pickLang(null, "en")).toBe("en");
    expect(pickLang(null, null)).toBe("fr");
  });
});

describe("langCookie", () => {
  it("keeps the choice a year on /admin, like the theme", () => {
    expect(langCookie("en")).toBe(`${LANG_COOKIE}=en; Path=/admin; Max-Age=31536000; SameSite=Lax`);
  });
});

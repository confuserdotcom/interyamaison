import { describe, expect, it } from "vitest";
import { THEME_COOKIE, nextTheme, parseTheme, themeCookie } from "./theme";

describe("parseTheme", () => {
  it("keeps the two forced themes", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
  });
  it("treats anything else as following the system", () => {
    for (const v of [undefined, "", "system", "DARK", "dark;", "<script>"]) expect(parseTheme(v)).toBe("system");
  });
});

describe("themeCookie", () => {
  it("scopes the cookie to the admin for a year", () => {
    expect(themeCookie("dark")).toBe(`${THEME_COOKIE}=dark; Path=/admin; Max-Age=31536000; SameSite=Lax`);
  });
  it("clears it when following the system", () => {
    expect(themeCookie("system")).toBe(`${THEME_COOKIE}=; Path=/admin; Max-Age=0; SameSite=Lax`);
  });
});

describe("nextTheme", () => {
  it("cycles system, light, dark", () => {
    expect(nextTheme("system")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
  });
});

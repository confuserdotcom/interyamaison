import { describe, expect, it } from "vitest";
import { AI_SEARCH_BOTS as SITE_BOTS } from "@/lib/seo";
import { AI_SEARCH_BOTS, allowed } from "./robots.mjs";

describe("robots.txt as a crawler reads it (CON-445)", () => {
  it("checks the crawlers the site names", () => {
    expect(AI_SEARCH_BOTS).toEqual(SITE_BOTS);
  });

  it("a crawler with its own group ignores the group for everyone", () => {
    const txt = "User-Agent: *\nDisallow: /admin\n\nUser-Agent: OAI-SearchBot\nAllow: /\n";
    expect(allowed(txt, "Googlebot", "/admin")).toBe(false);
    expect(allowed(txt, "OAI-SearchBot", "/admin")).toBe(true);
  });

  it("several names share one group, and the longest rule wins", () => {
    const txt = "User-Agent: A\nUser-Agent: B\nAllow: /\nDisallow: /admin\n";
    for (const bot of ["A", "b"]) {
      expect(allowed(txt, bot, "/fr")).toBe(true);
      expect(allowed(txt, bot, "/admin/x")).toBe(false);
    }
  });

  it("a site closed to everyone is closed, and no rule means open", () => {
    expect(allowed("User-Agent: *\nDisallow: /", "OAI-SearchBot", "/fr")).toBe(false);
    expect(allowed("User-Agent: *\nDisallow:", "OAI-SearchBot", "/fr")).toBe(true);
  });
});

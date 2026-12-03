import { describe, expect, it } from "vitest";
import { listHref, readListQuery } from "./listQuery";

const TABS = ["todo", "doing", "all"] as const;

describe("readListQuery", () => {
  it("falls back to the first tab and an empty search", () => {
    expect(readListQuery({}, TABS)).toEqual({ q: "", tab: "todo", filters: {} });
  });

  it("reads search, tab and filters", () => {
    const got = readListQuery({ q: "  Hind ", tab: "all", source: "shop", stage: ["late", "x"] }, TABS);
    expect(got).toEqual({ q: "Hind", tab: "all", filters: { source: "shop", stage: "late" } });
  });

  it("ignores an unknown tab instead of showing an empty page", () => {
    expect(readListQuery({ tab: "<script>" }, TABS).tab).toBe("todo");
  });

  it("caps the search so a pasted essay does not reach the database", () => {
    expect(readListQuery({ q: "a".repeat(500) }, TABS).q).toHaveLength(80);
  });

  it("drops the page number, which belongs to the pager", () => {
    expect(readListQuery({ page: "3" }, TABS).filters).toEqual({});
  });
});

describe("listHref", () => {
  const base = { q: "hind", tab: "todo", filters: { source: "shop" } };

  it("keeps the first tab out of the address", () => {
    expect(listHref("/admin/inbox", base, TABS)).toBe("/admin/inbox?q=hind&source=shop");
  });

  it("applies a change and goes back to page 1", () => {
    expect(listHref("/admin/inbox", base, TABS, { tab: "all" })).toBe("/admin/inbox?q=hind&tab=all&source=shop");
  });

  it("removes a filter set to null and an empty search", () => {
    expect(listHref("/admin/inbox", base, TABS, { q: "", filters: { source: null } })).toBe("/admin/inbox");
  });

  it("orders filters so the same view always has the same address", () => {
    const a = listHref("/x", { q: "", tab: "todo", filters: { b: "2", a: "1" } }, TABS);
    expect(a).toBe("/x?a=1&b=2");
  });
});

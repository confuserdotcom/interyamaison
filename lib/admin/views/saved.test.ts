import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineView, parseView } from "./query";
import { ViewName, isSavedHere, pinnedQuery, readSaved, savedHref, worthSaving } from "./saved";

const clients = defineView({
  layouts: ["list", "board", "cards"],
  filters: {
    stage: z.enum(["new", "quoted", "follow-up"]),
    city: z.string().regex(/^[a-z-]{1,30}$/),
  },
  sorts: ["last", "name"],
  groups: ["stage", "city"],
  defaults: { view: "list", sort: "-last", group: "stage" },
});

const p = (s: string) => new URLSearchParams(s);

describe("saved views (ADR 0007, CON-90)", () => {
  it("opens a saved view at the same address it was saved from", () => {
    const v = parseView(clients, p("view=board&f=stage:follow-up,city:oujda&sort=name"));
    expect(savedHref(clients, "/admin/clients", v)).toBe("/admin/clients?view=board&f=city%3Aoujda%2Cstage%3Afollow-up&sort=name");
  });

  it("always writes the layout, so the device's remembered layout cannot change a saved view", () => {
    const v = parseView(clients, p("f=stage:new"));
    expect(pinnedQuery(clients, v)).toBe("view=list&f=stage%3Anew");
  });

  it("drops what the page no longer knows instead of failing", () => {
    const stored = { view: "timeline", q: "Benali", f: { stage: ["new", "gone"], colour: ["red"] }, sort: { key: "price", dir: "asc" }, group: "colour" };
    expect(readSaved(clients, stored)).toEqual({ view: "list", q: "Benali", f: { stage: ["new"] }, sort: { key: "last", dir: "desc" }, group: "stage" });
  });

  it("reads garbage as the page's default view", () => {
    for (const junk of [null, 42, "f=stage:new", [], { f: "stage:new" }, { sort: "name" }]) {
      expect(readSaved(clients, junk)).toEqual(parseView(clients, p("")));
    }
  });

  it("knows the address on screen is the saved view whatever the order of filters", () => {
    const stored = parseView(clients, p("view=board&f=stage:new,city:oujda"));
    expect(isSavedHere(clients, p("f=city:oujda,stage:new&view=board"), stored)).toBe(true);
    expect(isSavedHere(clients, p("f=city:oujda&view=board"), stored)).toBe(false);
    expect(isSavedHere(clients, p("f=city:oujda,stage:new"), stored)).toBe(false);
  });

  it("offers to save only a view that differs from the default", () => {
    expect(worthSaving(clients, parseView(clients, p("")))).toBe(false);
    expect(worthSaving(clients, parseView(clients, p("view=list&sort=-last")))).toBe(false);
    expect(worthSaving(clients, parseView(clients, p("view=cards")))).toBe(true);
    expect(worthSaving(clients, parseView(clients, p("q=a")))).toBe(true);
  });

  it("tidies a name and refuses an empty or long one", () => {
    expect(ViewName.parse("  À   relancer ")).toBe("À relancer");
    expect(ViewName.safeParse("   ").success).toBe(false);
    expect(ViewName.safeParse("x".repeat(61)).success).toBe(false);
    expect(ViewName.safeParse("x".repeat(60)).success).toBe(true);
  });

  it("keeps the hidden columns (CON-176)", () => {
    const spec = defineView({ layouts: ["list"], filters: {}, sorts: ["a"], groups: [], defaults: { view: "list", sort: "a", group: null }, columns: ["x", "y"] });
    expect(readSaved(spec, { hide: ["y", "gone"] }).hide).toEqual(["y"]);
    expect(savedHref(spec, "/admin/p", { hide: ["y"] })).toBe("/admin/p?view=list&hide=y");
  });
});

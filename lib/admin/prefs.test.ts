import { describe, expect, it } from "vitest";

import { type NavEntry, type Sidebar, isGroup, pagesOf, sidebarFor } from "./nav";
import { DEFAULT_PREFS, applyPrefs, hideToggle, moveKey, parsePrefs, setSectionOrder } from "./prefs";

const owner = () => sidebarFor("owner");
const keys = (items: { key: string }[]) => items.map((i) => i.key);
const group = (s: Sidebar, k: string) => [...s.top, ...s.rest].filter(isGroup).find((g) => g.key === k);
const rows = (l: NavEntry[]) => l.map((e) => e.key);

describe("parsePrefs (what comes back from admin_prefs.nav)", () => {
  it("falls back to the defaults on anything it cannot read", () => {
    for (const raw of [null, undefined, "x", 3, [], { hidden: "invoices" }, { order: [1, 2] }]) expect(parsePrefs(raw)).toEqual(DEFAULT_PREFS);
  });

  it("keeps well-formed keys and drops the rest, part by part", () => {
    expect(parsePrefs({ hidden: ["invoices", "Bad Key", 7], order: ["clients", "orders"] })).toEqual({ hidden: ["invoices"], order: ["clients", "orders"] });
  });

  it("drops repeats and caps the lists so a row stays small", () => {
    const many = Array.from({ length: 200 }, (_, i) => `k${i}`);
    const p = parsePrefs({ hidden: ["a", "a", ...many], order: many });
    expect(p.hidden.filter((k) => k === "a")).toHaveLength(1);
    expect(p.hidden.length).toBeLessThanOrEqual(64);
    expect(p.order.length).toBeLessThanOrEqual(64);
  });
});

describe("applyPrefs (the sidebar after a person's choices)", () => {
  it("changes nothing with the defaults", () => {
    const s = owner();
    expect(applyPrefs(s, DEFAULT_PREFS, null)).toEqual(s);
  });

  it("hides an entry the person hid, wherever it lives now", () => {
    const s = applyPrefs(owner(), { hidden: ["invoices", "clients", "sav"], order: [] }, null);
    expect(keys(pagesOf(s))).not.toEqual(expect.arrayContaining(["invoices"]));
    expect(rows(s.top)).toEqual(["today", "inbox", "quotes", "orders", "atelier"]);
    expect(rows(s.account)).toEqual(["journal", "settings", "help"]);
  });

  it("ignores keys it does not know, so a renamed entry is never hidden by mistake", () => {
    const s = owner();
    expect(applyPrefs(s, { hidden: ["factures-old", "zzz"], order: ["nope"] }, null)).toEqual(s);
  });

  it("keeps the current page, marked muted, even when its entry is hidden", () => {
    const s = applyPrefs(owner(), { hidden: ["invoices", "dashboard"], order: [] }, "/admin/invoices");
    expect(group(s, "finances")!.items.map((i) => [i.key, i.muted])).toEqual([["invoices", true]]);
  });

  it("drops a group once every entry in it is hidden", () => {
    const s = applyPrefs(owner(), { hidden: ["dashboard", "invoices"], order: [] }, null);
    expect(rows(s.rest)).toEqual(["stock", "catalogue"]);
  });

  it("an order saved with the old sections still applies inside each new list", () => {
    const s = applyPrefs(owner(), { hidden: [], order: ["settings", "sav", "promotions", "dashboard", "orders", "clients"] }, null);
    expect(keys(group(s, "finances")!.items)).toEqual(["dashboard", "invoices"]);
    expect(keys(group(s, "catalogue")!.items)).toEqual(["promotions", "products", "shop", "prices"]);
    expect(rows(s.account)).toEqual(["settings", "sav", "journal", "help"]);
    // pages change places among themselves; Atelier keeps its row
    expect(rows(s.top)).toEqual(["orders", "clients", "today", "inbox", "atelier", "quotes"]);
  });

  it("puts an entry the person never placed after the ones they did, in the default order", () => {
    const s = applyPrefs(owner(), { hidden: [], order: ["suppliers"] }, null);
    expect(keys(group(s, "stock")!.items)).toEqual(["suppliers", "stock", "purchases"]);
  });

  it("never shows a place the role may not open, whatever the prefs say", () => {
    const all = keys(pagesOf(applyPrefs(sidebarFor("artisan"), { hidden: [], order: ["invoices", "settings"] }, null)));
    expect(all).not.toContain("invoices");
    expect(all).not.toContain("settings");
  });
});

describe("hideToggle, moveKey and setSectionOrder (the editing steps)", () => {
  it("a drag writes the section's new order and leaves other sections alone", () => {
    const p = setSectionOrder({ hidden: ["sav"], order: ["orders", "today", "quotes", "invoices"] }, ["invoices", "quotes", "sav"]);
    expect(p).toEqual({ hidden: ["sav"], order: ["orders", "today", "invoices", "quotes", "sav"] });
  });

  it("hides then shows again", () => {
    const p = hideToggle(DEFAULT_PREFS, "invoices");
    expect(p.hidden).toEqual(["invoices"]);
    expect(hideToggle(p, "invoices").hidden).toEqual([]);
  });

  it("moves an entry one step up or down within its section's current order", () => {
    const section = ["quotes", "invoices", "sav"];
    const p = moveKey(DEFAULT_PREFS, section, "sav", -1);
    expect(p.order).toEqual(["quotes", "sav", "invoices"]);
    expect(moveKey(p, ["quotes", "sav", "invoices"], "quotes", 1).order).toEqual(["sav", "quotes", "invoices"]);
  });

  it("does nothing at the ends", () => {
    expect(moveKey(DEFAULT_PREFS, ["a", "b"], "a", -1)).toEqual(DEFAULT_PREFS);
    expect(moveKey(DEFAULT_PREFS, ["a", "b"], "b", 1)).toEqual(DEFAULT_PREFS);
  });

  it("keeps other sections' order when one section moves", () => {
    const p = { hidden: [], order: ["orders", "today"] };
    expect(moveKey(p, ["quotes", "invoices"], "invoices", -1).order).toEqual(["orders", "today", "invoices", "quotes"]);
  });
});

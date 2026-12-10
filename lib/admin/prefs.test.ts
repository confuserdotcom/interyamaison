import { describe, expect, it } from "vitest";

import { moreFor, primaryFor } from "./nav";
import { DEFAULT_PREFS, applyPrefs, hideToggle, moveKey, parsePrefs, setSectionOrder } from "./prefs";

const owner = () => ({ primary: primaryFor("owner"), more: moreFor("owner") });
const keys = (items: { key: string }[]) => items.map((i) => i.key);
const group = (s: ReturnType<typeof applyPrefs>, k: string) => s.more.find((g) => g.key === k);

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

  it("hides an entry the person hid", () => {
    const s = applyPrefs(owner(), { hidden: ["invoices"], order: [] }, null);
    expect(keys(group(s, "ventes")!.items)).not.toContain("invoices");
  });

  it("hides a primary entry too", () => {
    const s = applyPrefs(owner(), { hidden: ["clients"], order: [] }, null);
    expect(keys(s.primary)).toEqual(["today", "inbox", "orders"]);
  });

  it("ignores keys it does not know, so a renamed entry is never hidden by mistake", () => {
    const s = owner();
    expect(applyPrefs(s, { hidden: ["factures-old", "zzz"], order: ["nope"] }, null)).toEqual(s);
  });

  it("keeps the current page, marked muted, even when its entry is hidden", () => {
    const s = applyPrefs(owner(), { hidden: ["invoices"], order: [] }, "/admin/invoices");
    const inv = group(s, "ventes")!.items.find((i) => i.key === "invoices");
    expect(inv?.muted).toBe(true);
    expect(group(s, "ventes")!.items.filter((i) => i.muted)).toHaveLength(1);
  });

  it("drops a section once every entry in it is hidden", () => {
    const s = applyPrefs(owner(), { hidden: ["dashboard", "settings"], order: [] }, null);
    expect(s.more.map((g) => g.key)).not.toContain("pilotage");
  });

  it("orders entries inside their own section, never moving one across sections", () => {
    const s = applyPrefs(owner(), { hidden: [], order: ["sav", "quotes", "orders", "clients"] }, null);
    expect(keys(group(s, "ventes")!.items)).toEqual(["sav", "quotes", "invoices"]);
    expect(keys(s.primary)).toEqual(["orders", "clients", "today", "inbox"]);
  });

  it("puts an entry the person never placed after the ones they did, in the default order", () => {
    const s = applyPrefs(owner(), { hidden: [], order: ["invoices"] }, null);
    expect(keys(group(s, "ventes")!.items)).toEqual(["invoices", "quotes", "sav"]);
  });

  it("never shows a place the role may not open, whatever the prefs say", () => {
    const s = applyPrefs({ primary: primaryFor("artisan"), more: moreFor("artisan") }, { hidden: [], order: ["invoices", "settings"] }, null);
    const all = [...s.primary, ...s.more.flatMap((g) => g.items)].map((i) => i.key);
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

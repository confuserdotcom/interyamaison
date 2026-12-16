import { describe, expect, it } from "vitest";

import { moreFor, primaryFor } from "./nav";
import { DEFAULT_PREFS, applyPrefs, cleanPrefs, hideToggle, migratePrefs, moveKey, parsePrefs, setSectionOrder, storedPrefs } from "./prefs";

const owner = () => ({ primary: primaryFor("owner"), more: moreFor("owner") });
const keys = (items: { key: string }[]) => items.map((i) => i.key);
const gestion = (s: ReturnType<typeof applyPrefs>) => s.more.find((g) => g.key === "gestion");

describe("parsePrefs (what comes back from admin_prefs.nav)", () => {
  it("falls back to the defaults on anything it cannot read", () => {
    for (const raw of [null, undefined, "x", 3, [], { hidden: "invoices" }, { order: [1, 2] }, { v: 2, hidden: "x" }])
      expect(parsePrefs(raw, "owner")).toEqual(DEFAULT_PREFS);
  });

  it("reads version 2 as it is: place keys", () => {
    expect(parsePrefs({ v: 2, hidden: ["finances"], order: ["clients", "orders"] }, "owner")).toEqual({ hidden: ["finances"], order: ["clients", "orders"] });
  });

  it("keeps well-formed keys and drops the rest, part by part", () => {
    expect(parsePrefs({ v: 2, hidden: ["finances", "Bad Key", 7], order: ["clients"] }, "owner")).toEqual({ hidden: ["finances"], order: ["clients"] });
  });

  it("drops repeats and caps the lists so a row stays small", () => {
    const many = Array.from({ length: 200 }, (_, i) => `k${i}`);
    const p = parsePrefs({ v: 2, hidden: ["a", "a", ...many], order: many }, "owner");
    expect(p.hidden.filter((k) => k === "a")).toHaveLength(1);
    expect(p.hidden.length).toBeLessThanOrEqual(64);
    expect(p.order.length).toBeLessThanOrEqual(64);
  });

  it("reads an older row (no v) through the migration, so nobody loses their sidebar", () => {
    expect(parsePrefs({ hidden: ["invoices", "dashboard"], order: ["clients"] }, "owner")).toEqual({ hidden: ["finances"], order: ["clients"] });
  });

  it("reads an emptied row (Rétablir) as the defaults", () => {
    expect(parsePrefs({}, "owner")).toEqual(DEFAULT_PREFS);
  });
});

describe("migratePrefs (the 20-entry sidebar's choices, carried to the 9 places, ADR 0021)", () => {
  it("keeps a place hidden when every page of it the person could see was hidden", () => {
    expect(migratePrefs({ hidden: ["production", "deliveries", "calendar"], order: [] }, "owner").hidden).toEqual(["atelier"]);
    expect(migratePrefs({ hidden: ["products", "shop", "prices", "promotions"], order: [] }, "owner").hidden).toEqual(["catalogue"]);
  });

  it("shows a place when the person kept one of its pages", () => {
    expect(migratePrefs({ hidden: ["production"], order: [] }, "owner").hidden).toEqual([]);
  });

  it("counts only the pages the role may open", () => {
    // the accountant's Atelier is the calendar alone: hiding it hid the whole place
    expect(migratePrefs({ hidden: ["calendar"], order: [] }, "accountant").hidden).toEqual(["atelier"]);
    // the artisan's Stock is Matériaux and Achats; Fournisseurs was never theirs
    expect(migratePrefs({ hidden: ["stock", "purchases"], order: [] }, "artisan").hidden).toEqual(["stock"]);
    expect(migratePrefs({ hidden: ["stock"], order: [] }, "artisan").hidden).toEqual([]);
  });

  it("keeps a one-page place hidden under its own key", () => {
    expect(migratePrefs({ hidden: ["clients", "quotes"], order: [] }, "owner").hidden).toEqual(["quotes", "clients"]);
  });

  it("drops the pages that left the sidebar (SAV, Journal, Réglages) and keys it does not know", () => {
    expect(migratePrefs({ hidden: ["sav", "journal", "settings", "zzz"], order: ["settings", "nope"] }, "owner")).toEqual(DEFAULT_PREFS);
  });

  it("turns the order into places, the first page of a place setting its rank", () => {
    expect(migratePrefs({ hidden: [], order: ["invoices", "deliveries", "clients", "production", "dashboard"] }, "owner").order).toEqual(["finances", "atelier", "clients"]);
  });

  it("without a role, counts every page of the place", () => {
    expect(migratePrefs({ hidden: ["calendar"], order: [] }).hidden).toEqual([]);
  });
});

describe("cleanPrefs and storedPrefs (what savePrefs writes)", () => {
  it("never migrates: the editor already speaks in place keys", () => {
    expect(cleanPrefs({ hidden: ["stock"], order: ["finances"] })).toEqual({ hidden: ["stock"], order: ["finances"] });
  });

  it("writes version 2", () => {
    expect(storedPrefs({ hidden: ["stock"], order: [] })).toEqual({ v: 2, hidden: ["stock"], order: [] });
  });
});

describe("applyPrefs (the sidebar after a person's choices)", () => {
  it("changes nothing with the defaults", () => {
    const s = owner();
    expect(applyPrefs(s, DEFAULT_PREFS, null)).toEqual(s);
  });

  it("hides a place in the Gestion section", () => {
    const s = applyPrefs(owner(), { hidden: ["finances"], order: [] }, null);
    expect(keys(gestion(s)!.items)).toEqual(["stock", "catalogue"]);
  });

  it("hides a daily place too", () => {
    const s = applyPrefs(owner(), { hidden: ["clients"], order: [] }, null);
    expect(keys(s.primary)).toEqual(["today", "inbox", "quotes", "orders", "atelier"]);
  });

  it("ignores keys it does not know, so a renamed entry is never hidden by mistake", () => {
    const s = owner();
    expect(applyPrefs(s, { hidden: ["factures-old", "zzz"], order: ["nope"] }, null)).toEqual(s);
  });

  it("keeps the current place, marked muted, even when the person hid it", () => {
    const s = applyPrefs(owner(), { hidden: ["finances"], order: [] }, "/admin/invoices");
    const fin = gestion(s)!.items.find((i) => i.key === "finances");
    expect(fin?.muted).toBe(true);
    expect(gestion(s)!.items.filter((i) => i.muted)).toHaveLength(1);
  });

  it("drops the section once every place in it is hidden", () => {
    const s = applyPrefs(owner(), { hidden: ["stock", "catalogue", "finances"], order: [] }, null);
    expect(s.more).toEqual([]);
  });

  it("orders places inside their own section, never moving one across sections", () => {
    const s = applyPrefs(owner(), { hidden: [], order: ["finances", "orders", "clients"] }, null);
    expect(keys(gestion(s)!.items)).toEqual(["finances", "stock", "catalogue"]);
    expect(keys(s.primary)).toEqual(["orders", "clients", "today", "inbox", "quotes", "atelier"]);
  });

  it("never shows a place the role may not open, whatever the prefs say", () => {
    const s = applyPrefs({ primary: primaryFor("artisan"), more: moreFor("artisan") }, { hidden: [], order: ["finances", "clients"] }, null);
    const all = [...s.primary, ...s.more.flatMap((g) => g.items)].map((i) => i.key);
    expect(all).not.toContain("finances");
    expect(all).not.toContain("clients");
  });
});

describe("hideToggle, moveKey and setSectionOrder (the editing steps)", () => {
  it("a drag writes the section's new order and leaves other sections alone", () => {
    const p = setSectionOrder({ hidden: ["finances"], order: ["orders", "today", "stock", "catalogue"] }, ["catalogue", "stock", "finances"]);
    expect(p).toEqual({ hidden: ["finances"], order: ["orders", "today", "catalogue", "stock", "finances"] });
  });

  it("hides then shows again", () => {
    const p = hideToggle(DEFAULT_PREFS, "finances");
    expect(p.hidden).toEqual(["finances"]);
    expect(hideToggle(p, "finances").hidden).toEqual([]);
  });

  it("moves an entry one step up or down within its section's current order", () => {
    const section = ["stock", "catalogue", "finances"];
    const p = moveKey(DEFAULT_PREFS, section, "finances", -1);
    expect(p.order).toEqual(["stock", "finances", "catalogue"]);
    expect(moveKey(p, ["stock", "finances", "catalogue"], "stock", 1).order).toEqual(["finances", "stock", "catalogue"]);
  });

  it("does nothing at the ends", () => {
    expect(moveKey(DEFAULT_PREFS, ["a", "b"], "a", -1)).toEqual(DEFAULT_PREFS);
    expect(moveKey(DEFAULT_PREFS, ["a", "b"], "b", 1)).toEqual(DEFAULT_PREFS);
  });

  it("keeps other sections' order when one section moves", () => {
    const p = { hidden: [], order: ["orders", "today"] };
    expect(moveKey(p, ["stock", "catalogue"], "catalogue", -1).order).toEqual(["orders", "today", "catalogue", "stock"]);
  });
});

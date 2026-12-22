import { describe, expect, it } from "vitest";
import { cartSlotLine, mondayOf, oujdaDay, slotLine, slotToShow } from "./nextSlot";

// Tuesday 22 December 2026, morning in Oujda
const now = new Date("2026-12-22T09:00:00Z");
const fresh = "2026-12-20T10:00:00Z";

describe("mondayOf", () => {
  it("finds the Monday of any day, Sunday included", () => {
    expect(mondayOf("2026-12-21")).toBe("2026-12-21");
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    expect(mondayOf("2027-01-14")).toBe("2027-01-11");
  });
  it("refuses what is not a real day", () => {
    expect(mondayOf("")).toBeNull();
    expect(mondayOf("2026-02-30")).toBeNull();
    expect(mondayOf("12/01/2027")).toBeNull();
  });
});

describe("oujdaDay", () => {
  it("is Oujda's day, not the server's", () => {
    // 23:30 UTC on 1 July is already 2 July in Oujda (UTC+1 outside Ramadan)
    expect(oujdaDay(new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
  });
});

describe("slotToShow", () => {
  it("shows nothing when nothing is set", () => {
    expect(slotToShow(undefined, now)).toBeNull();
    expect(slotToShow({ week: "", setAt: "" }, now)).toBeNull();
    expect(slotToShow({ week: "2027-01-12", setAt: "" }, now)).toBeNull();
  });
  it("says this week for a day of the current week", () => {
    expect(slotToShow({ week: "2026-12-24", setAt: fresh }, now)).toEqual({ when: "this-week" });
  });
  it("gives the Monday of a later week", () => {
    expect(slotToShow({ week: "2027-01-14", setAt: fresh }, now)).toEqual({ when: "week", monday: "2027-01-11" });
  });
  it("hides a week that is over", () => {
    expect(slotToShow({ week: "2026-12-18", setAt: fresh }, now)).toBeNull();
  });
  it("hides itself 14 days after the last update", () => {
    const slot = { week: "2027-01-14", setAt: "2026-12-08T09:00:00Z" };
    expect(slotToShow(slot, now)).not.toBeNull();
    expect(slotToShow(slot, new Date("2026-12-22T09:00:01Z"))).toBeNull();
  });
});

describe("slotLine", () => {
  it("speaks fr and en", () => {
    const slot = { week: "2027-01-14", setAt: "2027-01-02T09:00:00Z" };
    const jan = new Date("2027-01-05T09:00:00Z");
    expect(slotLine(slot, "fr", jan)).toBe("Prochain départ en fabrication : semaine du 11 janvier.");
    expect(slotLine(slot, "en", jan)).toBe("Next start in the workshop: week of 11 January.");
  });
  it("adds the year when the week is in another year", () => {
    expect(slotLine({ week: "2027-01-14", setAt: fresh }, "fr", now)).toBe("Prochain départ en fabrication : semaine du 11 janvier 2027.");
  });
  it("names the pieces on the checkout", () => {
    expect(slotLine({ week: "2026-12-23", setAt: fresh }, "fr", now, true)).toBe("Pièces sur commande : prochain départ en fabrication cette semaine.");
    expect(slotLine({ week: "2026-12-23", setAt: fresh }, "en", now, true)).toBe("Made-to-order pieces: next start in the workshop this week.");
  });
  it("is null when hidden", () => {
    expect(slotLine({ week: "2026-12-01", setAt: fresh }, "en", now)).toBeNull();
  });
});

describe("cartSlotLine", () => {
  const line = "Pièces sur commande : prochain départ en fabrication cette semaine.";
  it("shows only when the cart holds a made-to-order piece", () => {
    expect(cartSlotLine(line, [{ madeToOrder: false }, { madeToOrder: true }])).toBe(line);
  });
  it("never on an empty cart or a cart of in-stock pieces", () => {
    expect(cartSlotLine(line, [])).toBeNull();
    expect(cartSlotLine(line, [{ madeToOrder: false }, { madeToOrder: false }])).toBeNull();
  });
  it("never when the slot itself is hidden", () => {
    expect(cartSlotLine(null, [{ madeToOrder: true }])).toBeNull();
  });
});

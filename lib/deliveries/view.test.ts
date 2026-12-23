import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import {
  type DeliveryItem, type ReadyRow, type TripRow, deliveriesView, deliveryTotals, fromReady, fromTrip, groupDeliveryItems, legacyDeliveriesQuery, optionsOf, selectDeliveries,
} from "./view";

const TODAY = "2026-12-16";
const KARIM = "11111111-2222-4333-8444-555555555555";
const row: TripRow = {
  id: "t1", number: "C-2026-0001", client_name: "Salma Berrada", client_phone: "+212661234567", mode: "van", status: "planned",
  planned_on: TODAY, slot: null, city: "Oujda", client_city: null, driver_id: null, install: false, courier: null, tracking: null, tracking_url: null,
  cod_c: 0, items_n: 1, delivered_at: null, created_at: "2026-12-01T10:00:00Z",
};
const trip = (o: Partial<TripRow> = {}): DeliveryItem => fromTrip({ ...row, ...o }, TODAY, (id) => (id === KARIM ? "Karim" : "Ancien membre"))!;
const parcel = (o: Partial<TripRow> = {}) => trip({ mode: "courier", courier: "Amana", city: "Casablanca", ...o });
const ready = (o: Partial<ReadyRow> = {}) =>
  fromReady({ id: "r1", number: "C-2026-0009", due_on: null, created_at: "2026-12-01T10:00:00Z", client_name: "Lina", client_phone: null, client_city: "Berkane", ...o });
const q = (s = "") => parseView(deliveriesView, new URLSearchParams(s));
const ids = (l: readonly DeliveryItem[]) => l.map((i) => i.id).join();

describe("one row, one place (CON-173)", () => {
  it("puts a delivery on one day section", () => {
    const at = (o: Partial<TripRow>) => trip(o).agenda;
    expect(at({ planned_on: "2026-12-15" })).toBe("late");
    expect(at({ planned_on: TODAY })).toBe("today");
    expect(at({ planned_on: "2026-12-17" })).toBe("tomorrow");
    expect(at({ planned_on: "2026-12-23" })).toBe("week");
    expect(at({ planned_on: "2026-12-24" })).toBe("later");
    expect(at({ planned_on: null })).toBe("undated");
    expect(parcel({ status: "out", planned_on: "2026-12-01" }).agenda).toBe("courier");
    expect(at({ status: "delivered", delivered_at: "2026-12-14T09:00:00Z" })).toBe("done");
    expect(ready().agenda).toBe("ready");
  });
  it("leaves a cancelled delivery out", () => {
    expect(fromTrip({ ...row, status: "cancelled" }, TODAY, String)).toBeNull();
  });
  it("takes the delivery's city, else the client's, whatever its spelling", () => {
    expect(trip({ city: null, client_city: "Nador" }).zoneKey).toBe("z-nador");
    expect(trip({ city: "OUJDA " }).zoneKey).toBe(trip().zoneKey);
    expect(trip({ city: null }).zoneKey).toBe("none");
    expect(trip({ city: "وجدة" }).zoneKey).toBe("z-وجدة");
  });
  it("names who carries it: the driver, the courier, or nobody yet", () => {
    expect(trip({ driver_id: KARIM })).toMatchObject({ who: "Karim", whoKey: `d-${KARIM}` });
    expect(trip()).toMatchObject({ who: null, whoKey: "none" });
    expect(parcel({ courier: "CTM  Messagerie" }).whoKey).toBe("c-ctm-messagerie");
  });
  it("a delivered parcel has nothing left to collect, and its day is the day it arrived, not the day planned", () => {
    expect(parcel({ cod_c: 9_000 }).collectC).toBe(9_000);
    expect(parcel({ cod_c: 9_000, status: "delivered", delivered_at: "2026-12-14T12:00:00Z" })).toMatchObject({ collectC: 0, day: "2026-12-14" });
  });
});

describe("filters", () => {
  const all = [
    trip({ id: "van", driver_id: KARIM }), parcel({ id: "amana", planned_on: "2026-12-10" }), parcel({ id: "gone", status: "out" }),
    trip({ id: "done", status: "delivered", delivered_at: "2026-12-15T09:00:00Z" }), ready({ id: "ready" }),
  ];
  it("by state, day, zone, courier and mode", () => {
    const f = (s: string) => ids(selectDeliveries(all, q(`f=${s}`)));
    expect(f("state:ready")).toBe("ready");
    expect(f("state:out")).toBe("gone");
    expect(f("day:late")).toBe("amana");
    expect(f("day:late,day:today")).toBe("amana,van");
    expect(f("zone:z-berkane")).toBe("ready");
    expect(f(`courier:d-${KARIM}`)).toBe("van");
    expect(f("courier:c-amana")).toBe("amana,gone");
    expect(f("mode:van")).toBe("van,done");
    expect(f("mode:courier,day:today")).toBe("");
  });
  it("by client, the same person on a trip and on a ready order", () => {
    const mine = ready({ id: "mine", client_name: "Salma B.", client_phone: "0661 23 45 67" });
    expect(mine.clientKey).toBe(trip().clientKey);
    expect(ids(selectDeliveries([...all, mine], q(`f=client:${mine.clientKey},state:ready`)))).toBe("mine");
  });
  it("searches the number, client, city, tracking and phone", () => {
    const one = [parcel({ tracking: "AM123MA" })];
    for (const s of ["0001", "berrada", "casa", "am123", "0661 23"]) expect(selectDeliveries(one, q(`q=${encodeURIComponent(s)}`))).toHaveLength(1);
    expect(selectDeliveries(one, q("q=nador"))).toHaveLength(0);
  });
  it("keeps an Arabic city through the address", () => {
    expect(q(`f=${encodeURIComponent("zone:z-وجدة")}`).f.zone).toEqual(["z-وجدة"]);
  });
});

describe("sort", () => {
  const a = trip({ id: "a", planned_on: "2026-12-18", slot: "evening" }), b = trip({ id: "b", planned_on: "2026-12-18", slot: "morning" });
  const c = parcel({ id: "c", planned_on: "2026-12-16", cod_c: 500 }), none = parcel({ id: "n", planned_on: null, cod_c: 900 });
  const old = trip({ id: "old", status: "delivered", delivered_at: "2026-12-11T09:00:00Z" }), fresh = trip({ id: "fresh", status: "delivered", delivered_at: "2026-12-15T09:00:00Z" });
  const all = [old, none, a, fresh, b, c];
  it("by day, then by time of day; no date after dates, delivered last and newest first, both ways", () => {
    expect(ids(selectDeliveries(all, q()))).toBe("c,b,a,n,fresh,old");
    expect(ids(selectDeliveries(all, q("sort=-day")))).toBe("b,a,c,n,fresh,old");
  });
  it("by amount to collect, soonest first when equal", () => {
    expect(ids(selectDeliveries(all, q("sort=-collect")))).toBe("n,c,b,a,fresh,old");
    expect(ids(selectDeliveries(all, q("sort=collect")))).toBe("b,a,c,n,fresh,old");
  });
  it("ready orders by promised day", () => {
    expect(ids(selectDeliveries([ready({ id: "x" }), ready({ id: "y", due_on: "2026-12-20" }), ready({ id: "z", due_on: "2026-12-18" })], q()))).toBe("z,y,x");
  });
});

describe("sections and totals", () => {
  const all = selectDeliveries([
    parcel({ id: "1", planned_on: "2026-12-10", cod_c: 100 }), parcel({ id: "2", planned_on: "2026-12-11", cod_c: 250 }),
    parcel({ id: "3", status: "out", cod_c: 1_000 }), ready({ id: "4" }), trip({ id: "5", city: null }),
    parcel({ id: "6", status: "delivered", delivered_at: "2026-12-15T09:00:00Z", cod_c: 7_000 }),
  ], q());
  it("days in reading order, each with its count and cash to collect", () => {
    expect(groupDeliveryItems(all, "day").map((s) => [s.key, s.rows.length, s.collectC])).toEqual([
      ["late", 2, 350], ["today", 1, 0], ["ready", 1, 0], ["courier", 1, 1_000], ["done", 1, 0],
    ]);
  });
  it("states in their own order", () => {
    expect(groupDeliveryItems(all, "state").map((s) => s.key)).toEqual(["ready", "planned", "out", "delivered"]);
  });
  it("cities and people by first appearance, the unknown last, with their names", () => {
    expect(groupDeliveryItems(all, "zone").map((s) => [s.key, s.label])).toEqual([["z-casablanca", "Casablanca"], ["z-berkane", "Berkane"], ["none", null]]);
    expect(groupDeliveryItems(all, "courier").map((s) => [s.key, s.label, s.collectC])).toEqual([["c-amana", "Amana", 1_350], ["none", null, 0]]);
  });
  it("shows an empty today only when asked, and only by day", () => {
    const late = all.slice(0, 1);
    expect(groupDeliveryItems(late, "day", true).map((s) => [s.key, s.rows.length])).toEqual([["late", 1], ["today", 0]]);
    expect(groupDeliveryItems(late, "day").map((s) => s.key)).toEqual(["late"]);
    expect(groupDeliveryItems(late, "state", true).map((s) => s.key)).toEqual(["planned"]);
  });
  it("one block without a group", () => {
    expect(groupDeliveryItems(all, null)).toMatchObject([{ key: "all", collectC: 1_350 }]);
  });
  it("sums up the list", () => {
    expect(deliveryTotals(all)).toEqual({ today: 1, late: 2, coming: 0, undated: 0, courier: 1, ready: 1, collectC: 1_350 });
  });
  it("counts every open delivery once, also one for another day or without a day (CON-436)", () => {
    const days = [TODAY, "2026-12-10", "2026-12-17", "2026-12-20", "2027-02-01", null].map((planned_on, i) => trip({ id: `d${i}`, planned_on }));
    const { collectC, ...counts } = deliveryTotals([...days, parcel({ id: "c", status: "out" }), ready()]);
    expect(counts).toEqual({ today: 1, late: 1, coming: 3, undated: 1, courier: 1, ready: 1 });
    expect(collectC).toBe(0);
  });
  it("offers each city once, by name, not the missing one", () => {
    expect(optionsOf(all, "zone")).toEqual([{ value: "z-berkane", label: "Berkane" }, { value: "z-casablanca", label: "Casablanca" }]);
  });
});

describe("links from before the views (?qui=)", () => {
  const f = (qui: string) => q(legacyDeliveriesQuery({ qui })!).f;
  it("become the same filter", () => {
    expect(f("van")).toEqual({ mode: ["van"] });
    expect(f("courier")).toEqual({ mode: ["courier"] });
    expect(f(KARIM.toUpperCase())).toEqual({ courier: [`d-${KARIM}`] });
    expect(f("c:CTM Messagerie")).toEqual({ courier: ["c-ctm-messagerie"] });
  });
  it("an empty or unknown one opens the whole list, as before", () => {
    expect(legacyDeliveriesQuery({ qui: "" })).toBe("");
    expect(legacyDeliveriesQuery({ qui: "x" })).toBe("");
  });
  it("leaves a new address alone", () => {
    expect(legacyDeliveriesQuery({ f: "mode:van" })).toBeNull();
    expect(legacyDeliveriesQuery({})).toBeNull();
  });
});

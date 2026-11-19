import { describe, expect, test } from "vitest";
import { type Dated, deliveryLabel, groupDeliveries, isDay, isLateDelivery, parseDelivery, trackingLink } from "./plan";

const form = (x: Record<string, string>) => (k: string) => x[k] ?? null;
const ID = "0b5e3f7a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

describe("parseDelivery", () => {
  test("the van: keeps its own fields and drops the courier's", () => {
    const r = parseDelivery(form({ mode: "van", planned_on: "2026-11-20", slot: "morning", address: " Rue 12 ", city: "Oujda", driver_id: ID, install: "on", courier: "Amana", fee: "45", cod: "100" }), [ID, ID, "x"]);
    expect(r).toEqual({ p: {
      mode: "van", planned_on: "2026-11-20", slot: "morning", address: "Rue 12", city: "Oujda", driver_id: ID, install: true,
      courier: null, tracking: null, tracking_url: null, fee_c: 0, cod_c: 0, note: null, items: [ID],
    } });
  });

  test("a courier: name needed, amounts in centimes, van fields dropped", () => {
    expect(parseDelivery(form({ mode: "courier" }), [])).toEqual({ error: expect.stringContaining("coursier") });
    const r = parseDelivery(form({ mode: "courier", courier: "Amana", tracking: "AM1", tracking_url: "https://amana.ma/t?n=AM1", fee: "45", cod: "1 500,50", slot: "morning", install: "on", driver_id: ID }), []);
    expect(r).toMatchObject({ p: { courier: "Amana", tracking: "AM1", tracking_url: "https://amana.ma/t?n=AM1", fee_c: 4500, cod_c: 150050, slot: null, install: false, driver_id: null } });
  });

  test("refuses what the database would", () => {
    expect(parseDelivery(form({}), [])).toHaveProperty("error");
    expect(parseDelivery(form({ mode: "van", planned_on: "2026-02-30" }), [])).toHaveProperty("error");
    expect(parseDelivery(form({ mode: "van", slot: "night" }), [])).toHaveProperty("error");
    expect(parseDelivery(form({ mode: "van", driver_id: "bob" }), [])).toHaveProperty("error");
    expect(parseDelivery(form({ mode: "van", address: "x".repeat(301) }), [])).toHaveProperty("error");
    expect(parseDelivery(form({ mode: "courier", courier: "A", tracking_url: "javascript:alert(1)" }), [])).toHaveProperty("error");
    expect(parseDelivery(form({ mode: "courier", courier: "A", cod: "abc" }), [])).toHaveProperty("error");
  });
});

test("tracking links are https only", () => {
  expect(trackingLink("https://x.ma/a?b=1")).toBe("https://x.ma/a?b=1");
  expect(trackingLink("http://x.ma")).toBeNull();
  expect(trackingLink("javascript:alert(1)")).toBeNull();
  expect(trackingLink("https://x.ma/a b")).toBeNull();
  expect(trackingLink("")).toBeNull();
});

test("calendar days", () => {
  expect(isDay("2026-11-19")).toBe(true);
  expect(isDay("2026-13-01")).toBe(false);
  expect(isDay("19/11/2026")).toBe(false);
});

test("labels follow the mode", () => {
  expect(deliveryLabel("out", "van")).toBe("En route");
  expect(deliveryLabel("out", "courier")).toBe("Chez le coursier");
});

test("the deliveries page groups by day", () => {
  const d = (planned_on: string | null, status: Dated["status"] = "planned", mode: Dated["mode"] = "van") => ({ planned_on, status, mode });
  const list = [d("2026-11-18"), d("2026-11-19"), d("2026-11-20"), d("2026-11-25"), d("2026-12-01"), d(null), d("2026-11-10", "out", "courier"), d("2026-11-19", "delivered")];
  const g = groupDeliveries(list, "2026-11-19");
  expect([g.late, g.today, g.tomorrow, g.week, g.later, g.undated, g.courier].map((x) => x.length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  expect(isLateDelivery(list[0], "2026-11-19")).toBe(true);
  expect(isLateDelivery(list[6], "2026-11-19")).toBe(false);
  expect(isLateDelivery(list[7], "2026-11-19")).toBe(false);
});

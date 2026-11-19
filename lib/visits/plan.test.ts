import { describe, expect, test } from "vitest";
import { type CalItem, addDays, byDay, cmToMm, dayName, measureLines, mmToCm, mondayOf, parseMeasures, parseVisit, visitRefusal, weekDays, weekLabel } from "./plan";

const form = (o: Record<string, string>) => (k: string) => o[k] ?? null;
const REQ = "3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b";

describe("parseVisit", () => {
  test("a measure visit from a request, in Oujda's time", () => {
    const r = parseVisit(form({ kind: "measure", request: REQ, day: "2026-06-24", time: "10:30", minutes: "60", address: " Rue 8, Al Qods ", city: "Oujda", staff: "" }), true);
    // June 2026: Morocco is at UTC+1 (the zone data decides, never a fixed offset)
    expect(r).toEqual({ p: { kind: "measure", request_id: REQ, starts_at: "2026-06-24T09:30:00.000Z", minutes: 60, address: "Rue 8, Al Qods", city: "Oujda", staff_id: null, note: null } });
  });
  test("what's missing is said plainly", () => {
    expect(parseVisit(form({ kind: "x", request: REQ, day: "2026-06-24", time: "10:30", minutes: "60" }), true)).toHaveProperty("error");
    expect(parseVisit(form({ kind: "showroom", request: REQ, time: "10:30", minutes: "30" }), true)).toEqual({ error: "Choisissez le jour." });
    expect(parseVisit(form({ kind: "showroom", request: REQ, day: "2026-06-24", minutes: "30" }), true)).toEqual({ error: "Choisissez l'heure." });
    expect(parseVisit(form({ kind: "showroom", request: REQ, day: "2026-02-30", time: "10:30", minutes: "30" }), true)).toEqual({ error: "Cette date n'existe pas." });
    expect(parseVisit(form({ kind: "showroom", request: REQ, day: "2026-06-24", time: "10:30", minutes: "7" }), true)).toEqual({ error: "Choisissez une durée." });
    expect(parseVisit(form({ kind: "measure", request: REQ, day: "2026-06-24", time: "10:30", minutes: "60" }), true)).toEqual({ error: "Écrivez l'adresse où prendre les mesures." });
    expect(parseVisit(form({ kind: "showroom", day: "2026-06-24", time: "10:30", minutes: "30" }), true)).toEqual({ error: "Ce client n'existe plus." });
    expect(parseVisit(form({ kind: "showroom", client: REQ, day: "2026-06-24", time: "10:30", minutes: "30", staff: "Karim" }), true)).toHaveProperty("error");
  });
  test("a change keeps the kind and the client out of it", () => {
    const r = parseVisit(form({ kind: "measure", request: REQ, day: "2026-06-24", time: "15:00", minutes: "90" }), false);
    expect(r).toEqual({ p: { starts_at: "2026-06-24T14:00:00.000Z", minutes: 90, address: null, city: null, staff_id: null, note: null } });
  });
});

describe("sizes", () => {
  test("centimetres, with a comma or a dot", () => {
    expect(cmToMm("80")).toBe(800);
    expect(cmToMm("80,5")).toBe(805);
    expect(cmToMm(" 80.5 cm ")).toBe(805);
    expect(cmToMm("80,55")).toBeNull();
    expect(cmToMm("huit")).toBeNull();
    expect(cmToMm("")).toBeNull();
    expect(mmToCm(805)).toBe("80,5");
    expect(mmToCm(1200)).toBe("120");
  });
  test("rows: blank ones skipped, half-filled ones refused", () => {
    expect(parseMeasures([
      { label: "Entrée", w: "80", h: "120,5", note: " prise à gauche " },
      { label: "", w: "", h: "", note: "" },
    ])).toEqual({ measures: [{ label: "Entrée", w_mm: 800, h_mm: 1205, note: "prise à gauche" }] });
    expect(parseMeasures([{ label: "Entrée", w: "80", h: "", note: "" }])).toHaveProperty("error");
    expect(parseMeasures([{ label: "", w: "80", h: "120", note: "" }])).toHaveProperty("error");
    expect(parseMeasures([{ label: "Entrée", w: "3", h: "120", note: "" }])).toHaveProperty("error");
    expect(parseMeasures([{ label: "Entrée", w: "700", h: "120", note: "" }])).toHaveProperty("error");
  });
  test("each size becomes a quote line with its price to set", () => {
    expect(measureLines([{ label: "Entrée", w_mm: 805, h_mm: 1200, note: "prise à gauche" }])).toEqual([
      { kind: "item", label: "Miroir sur mesure, entrée", detail: "Dimensions : 80,5 × 120 cm (mesuré sur place)\nprise à gauche", qty: 1, unit_c: 0, discount_c: 0 },
    ]);
  });
});

describe("the calendar's week", () => {
  test("Monday to Sunday, across months", () => {
    expect(mondayOf("2026-11-19")).toBe("2026-11-16");
    expect(mondayOf("2026-11-16")).toBe("2026-11-16");
    expect(mondayOf("2026-11-22")).toBe("2026-11-16");
    expect(weekDays("2026-11-30")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(weekLabel("2026-11-16")).toBe("16 – 22 novembre");
    expect(weekLabel("2026-11-30")).toBe("30 novembre – 6 décembre");
    expect(dayName("2026-11-19")).toBe("jeudi 19 novembre");
  });
  test("each day in time order", () => {
    const it = (key: string, day: string, sort: number): CalItem => ({ key, day, sort, when: "", kind: "measure", who: key, what: "", href: "", done: false, person: null });
    const m = byDay(["2026-11-16", "2026-11-17"], [it("b", "2026-11-16", 600), it("a", "2026-11-16", 540), it("x", "2026-11-30", 1), it("c", "2026-11-17", 9999)]);
    expect(m.get("2026-11-16")!.map((i) => i.key)).toEqual(["a", "b"]);
    expect(m.get("2026-11-17")!.map((i) => i.key)).toEqual(["c"]);
    expect([...m.keys()]).toHaveLength(2);
  });
});

test("refusals in words", () => {
  expect(visitRefusal({ message: "staff_busy" }, "10:30")).toBe("Cette personne a déjà un rendez-vous à 10 h 30 à ce moment-là.");
  expect(visitRefusal({ message: "stale" })).toMatch(/Rechargez/);
});

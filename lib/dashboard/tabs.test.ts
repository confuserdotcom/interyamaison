import { describe, expect, test } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { ordersView } from "@/lib/orders/view";
import { formatMAD } from "@/lib/money";
import { type Dashboard, PARTS } from "./report";
import { TABS, TAB_PARTS, figures, readTab } from "./tabs";

const D: Dashboard = {
  from: "2026-11-01", to: "2026-11-19", today: "2026-11-19", demo: false, bucket: "day",
  money: { quoted_c: 0, quotes: 0, confirmed_c: 495000, orders: 1, received_c: 150000, held_c: 0, to_collect_c: 395000, by_method: [] },
  funnel: { requests: 0, configurator: 0, replied: 0, quoted: 0, ordered: 0, delivered: 0 },
  speed: { reply_h: 2, reply_24h: 3, replied: 3, quote_d: null, delivery_d: null, late: [
    { number: "C-1", client: "A", due_on: "2026-10-20", status: "ready" }, { number: "C-2", client: "B", due_on: "2026-11-10", status: "ready" },
  ] },
  sells: { items: [], clients: [], cities: [] }, sources: [], staff: [],
  stock: { low: [], sales_c: 495000, cost_c: 120000, unpriced: 0, costed: 1, orders: 1 },
  series: [],
};
const P: Dashboard = { ...D, money: { ...D.money, received_c: 100000, confirmed_c: 0 }, speed: { ...D.speed, reply_h: 4 }, stock: { ...D.stock, cost_c: 245000 } };
const by = (d: Dashboard, p: Dashboard | null) => Object.fromEntries(figures(d, p).map((f) => [f.id, f]));

describe("dashboard tabs", () => {
  test("an unknown tab opens the first", () => {
    expect(readTab("speed")).toBe("speed");
    expect(readTab(undefined)).toBe("sales");
    expect(readTab("nope")).toBe("sales");
  });
  test("every part of the report is in exactly one tab's CSV", () => {
    expect(TABS.flatMap((x) => TAB_PARTS[x]).sort()).toEqual([...PARTS].sort());
  });
});

describe("the six figures", () => {
  test("in the order of the spec, each against the period before", () => {
    expect(figures(D, P).map((f) => f.id)).toEqual(["received", "to-collect", "confirmed", "reply", "late", "margin"]);
    const f = by(D, P);
    expect(f.received.change).toBe(50);
    expect(f.confirmed.change).toBeNull(); // nothing the period before
    expect(f.reply.change).toBe(-50);
    expect(f.margin.change).toBe(50); // 3 750 against 2 500
    expect(f.margin.note).toBe("76 % des ventes");
  });
  test("a database without the end-of-period figures yet: no change claimed; late says how many were promised in the period", () => {
    const f = by(D, P);
    expect([f["to-collect"].change, f.late.change]).toEqual([null, null]);
    expect(f.late.value).toBe("2");
    expect(f.late.note).toBe("dont 1 sur la période");
  });
  test("money to collect and late orders compare their end-of-period figures (CON-240)", () => {
    const end = (d: Dashboard, c: number, late: number): Dashboard => ({ ...d, money: { ...d.money, to_collect_end_c: c }, speed: { ...d.speed, late_end: late } });
    const f = by(end(D, 395000, 2), end(P, 500000, 4));
    expect(f["to-collect"].change).toBe(-21); // 3 950 against 5 000
    expect(f.late.change).toBe(-50);
    expect(f["to-collect"].value).toBe(formatMAD(395000)); // the value is still today's
  });
  test("the first reply is the median when the database gives it (CON-240)", () => {
    const f = by({ ...D, speed: { ...D.speed, reply_med_h: 1 } }, { ...P, speed: { ...P.speed, reply_med_h: 4 } });
    expect([f.reply.change, f.reply.note]).toEqual([-75, "médiane"]);
  });
  test("nothing to show reads as a dash, not a zero", () => {
    const f = by({ ...D, speed: { ...D.speed, reply_h: null, replied: 0, late: [] }, stock: { ...D.stock, costed: 0 } }, P);
    expect([f.reply.value, f.reply.change, f.reply.note]).toEqual(["–", null, "aucune réponse"]);
    expect([f.margin.value, f.margin.change]).toEqual(["–", null]);
    expect(f.late.note).toBe("aujourd'hui");
  });
  test("without the period before, the figures stand alone", () => {
    expect(figures(D, null).every((f) => f.change === null)).toBe(true);
  });
  test("a link into Orders is an address that list understands", () => {
    const f = by(D, P);
    const read = (id: string) => parseView(ordersView, new URL(f[id].href, "http://x").searchParams).f;
    expect(read("received")).toEqual({ pay: ["paid"] });
    expect(read("to-collect")).toEqual({ pay: ["due"] });
    expect(read("confirmed")).toEqual({ stage: ["delivered", "open"] });
    expect(read("late")).toEqual({ promised: ["overdue"] });
  });
});

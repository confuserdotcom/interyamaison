import { describe, expect, test } from "vitest";
import { cell, csvFile, dirhams, toCsv } from "./csv";
import { bucketLabel, change, daysBetween, isDay, periodLabel, previous, rate, readPeriod } from "./period";
import { type Dashboard, csvParts, foldMethods, foldSources, funnelSteps, hours, margin, methodLabel, valueLabel } from "./report";

describe("period", () => {
  const today = "2026-11-19"; // a Thursday
  test("this week starts on Monday, this month on the 1st, this year on 1 January; all end today", () => {
    expect(readPeriod({ p: "week" }, today)).toEqual({ kind: "week", from: "2026-11-16", to: today });
    expect(readPeriod({ p: "week" }, "2026-11-16")).toMatchObject({ from: "2026-11-16" });
    expect(readPeriod({ p: "week" }, "2026-11-22")).toMatchObject({ from: "2026-11-16" }); // Sunday
    expect(readPeriod({ p: "month" }, today)).toEqual({ kind: "month", from: "2026-11-01", to: today });
    expect(readPeriod({ p: "year" }, today)).toEqual({ kind: "year", from: "2026-01-01", to: today });
  });
  test("unknown or broken input falls back to this month, saying why", () => {
    expect(readPeriod({}, today)).toMatchObject({ kind: "month", from: "2026-11-01" });
    expect(readPeriod({ p: "decade" }, today)).toMatchObject({ kind: "month" });
    expect(readPeriod({ p: "custom", from: "2026-02-30", to: "2026-03-01" }, today)).toMatchObject({ kind: "month", error: "Choisissez deux dates valables." });
    expect(readPeriod({ p: "custom", from: "2026-03-02", to: "2026-03-01" }, today)).toMatchObject({ kind: "month", error: "La date de fin est avant la date de début." });
    expect(readPeriod({ p: "custom", from: "2000-01-01", to: "2026-01-01" }, today)).toMatchObject({ error: "Dix ans au plus." });
    expect(readPeriod({ p: "custom", from: "2026-01-05", to: "2026-02-04" }, today)).toEqual({ kind: "custom", from: "2026-01-05", to: "2026-02-04" });
  });
  test("days, the period before, labels", () => {
    expect(isDay("2024-02-29")).toBe(true);
    expect(isDay("2023-02-29")).toBe(false);
    expect(daysBetween("2026-11-01", "2026-11-19")).toBe(19);
    expect(previous({ from: "2026-11-01", to: "2026-11-19" })).toEqual({ from: "2026-10-13", to: "2026-10-31" });
    expect(previous({ from: "2026-03-01", to: "2026-03-01" })).toEqual({ from: "2026-02-28", to: "2026-02-28" });
    expect(periodLabel("2026-11-01", "2026-11-19")).toBe("1 – 19 nov. 2026");
    expect(periodLabel("2026-10-28", "2026-11-03")).toBe("28 oct. – 3 nov. 2026");
    expect(periodLabel("2025-12-28", "2026-01-03")).toBe("28 déc. 2025 – 3 janv. 2026");
    expect(periodLabel("2026-11-19", "2026-11-19")).toBe("19 nov. 2026");
    expect(bucketLabel("2026-11-16", "week")).toBe("sem. du 16 nov.");
    expect(bucketLabel("2026-11-01", "month")).toBe("nov. 26");
    expect(bucketLabel("2026-11-03", "day")).toBe("3 nov.");
  });
  test("change and rate say nothing when there is nothing to compare with", () => {
    expect(change(150, 100)).toBe(50);
    expect(change(50, 100)).toBe(-50);
    expect(change(5, 0)).toBeNull();
    expect(rate(1, 3)).toBe(33);
    expect(rate(0, 0)).toBeNull();
  });
});

describe("csv", () => {
  test("semicolons, quotes, comma decimals, formulas defused", () => {
    expect(cell("Miroir; arche")).toBe('"Miroir; arche"');
    expect(cell('Dit "oui"')).toBe('"Dit ""oui"""');
    expect(cell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(cell("-2+3")).toBe("'-2+3");
    expect(cell(-25.5)).toBe("-25,5");
    expect(cell(null)).toBe("");
    expect(cell(Number.NaN)).toBe("");
    expect(dirhams(255050)).toBe(2550.5);
    expect(toCsv(["a", "b"], [[1, "x"], [null, 2.5]])).toBe("a;b\r\n1;x\r\n;2,5");
  });
  test("a file starts with a byte-order mark and keeps titles apart", () => {
    const f = csvFile([{ title: "Argent", head: ["Ligne"], rows: [["Encaissé"]] }, { title: "Équipe", head: ["Nom"], rows: [] }]);
    expect(f.startsWith("﻿Argent\r\nLigne\r\nEncaissé\r\n\r\nÉquipe\r\nNom")).toBe(true);
  });
});

const D: Dashboard = {
  from: "2026-11-01", to: "2026-11-19", today: "2026-11-19", demo: false, bucket: "day",
  money: { quoted_c: 495000, quotes: 1, confirmed_c: 495000, orders: 1, received_c: 100000, held_c: 0, to_collect_c: 395000, by_method: [{ method: "transfer", c: 100000 }] },
  funnel: { requests: 4, configurator: 3, replied: 3, quoted: 2, ordered: 1, delivered: 0 },
  speed: { reply_h: 2, reply_24h: 3, replied: 3, quote_d: 0.5, delivery_d: null, late: [{ number: "C-2026-0001", client: "Amal", due_on: "2026-11-10", status: "ready" }] },
  sells: { items: [{ dim: "shape", key: "arch", sold: 2, asked: 1 }, { dim: "size", key: "90-120", sold: 2, asked: 1 }], clients: [{ kind: "private", orders: 1, c: 495000 }], cities: [{ city: "oujda", orders: 1, c: 495000 }] },
  sources: [{ source: "configurator", requests: 3, ordered: 1 }],
  staff: [{ id: "x", name: "Salma", role: "staff", replies: 4, requests: 3, first: 3, reply_h: 2 }],
  stock: { low: [], sales_c: 495000, cost_c: 120000, unpriced: 0, costed: 1, orders: 1 },
  series: [{ from: "2026-11-01", requests: 4, orders: 1, received_c: 100000 }],
};

describe("report", () => {
  test("past five sources, the smallest fold into one row with their totals (CON-313)", () => {
    const row = (source: string, requests: number, ordered = 0) => ({ source, requests, ordered });
    const five = [row("configurator", 9), row("contact", 5), row("pro", 3), row("whatsapp", 2), row("phone", 1)];
    expect(foldSources(five)).toEqual(five);
    const seven = [...five, row("showroom", 2, 1), row("other", 1, 1)];
    expect(foldSources(seven)).toEqual([row("configurator", 9), row("contact", 5), row("pro", 3), row("showroom", 2, 1), row("more", 4, 1)]);
    expect(foldSources(seven).reduce((n, x) => n + x.requests, 0)).toBe(23);
  });

  test("past four payment methods, the smallest fold into one row with their total (CON-322)", () => {
    const row = (method: string, c: number) => ({ method, c });
    const four = [row("cmi", 900), row("cash", 500), row("transfer", 300), row("cod", 100)];
    expect(foldMethods(four)).toEqual(four);
    const six = [row("cheque", 50), ...four, row("card_terminal", 200)];
    expect(foldMethods(six)).toEqual([row("cmi", 900), row("cash", 500), row("transfer", 300), row("more", 350)]);
    expect(foldMethods(six).reduce((n, x) => n + x.c, 0)).toBe(2050);
    expect(methodLabel("more")).toBe("Autres moyens");
  });

  test("words for figures", () => {
    expect(hours(null)).toBe("–");
    expect(hours(0.25)).toBe("15 min");
    expect(hours(3.5)).toBe("3,5 h");
    expect(hours(50)).toBe("2 j 2 h");
    expect(hours(48)).toBe("2 j");
    expect(valueLabel("shape", "arch")).toBe("Arche");
    expect(valueLabel("frame", "none")).toBe("Sans cadre");
    expect(valueLabel("size", "ge160")).toBe("160 cm et plus");
    expect(valueLabel("glass", "mystery")).toBe("mystery");
  });
  test("funnel rates step to step, margin only when an order is costed", () => {
    expect(funnelSteps(D.funnel).map((s) => s.rate)).toEqual([null, 75, 67, 50, 0]);
    expect(margin(D.stock)).toEqual({ c: 375000, pct: 76 });
    expect(margin({ ...D.stock, costed: 0 })).toBeNull();
  });
  test("every part of the page exports, money in dirhams", () => {
    const p = csvParts(D);
    expect(Object.keys(p)).toEqual(["money", "series", "funnel", "speed", "sells", "sources", "staff", "stock"]);
    expect(p.money.rows[0]).toEqual(["Devis envoyés", 4950, 1]);
    expect(p.money.rows).toContainEqual(["Encaissé : Virement", 1000, null]);
    expect(p.sells.rows).toContainEqual(["Formes", "Arche", 2, 1]);
    expect(p.sources.rows).toEqual([["Configurateur", 3, 1, 33]]);
    expect(p.speed.rows).toContainEqual(["En retard : C-2026-0001, Amal", "2026-11-10"]);
    expect(p.stock.rows).toContainEqual(["Marge (%)", 76]);
  });
  test("with PostHog on, the site part leads, with its own steps and sources", () => {
    const site = { visits: 200, pageviews: 600, configurator: 80, designing: 40, finished: 10, requests: 4,
      sources: [{ source: "instagram" as const, visits: 120 }], pages: [{ page: "/configurateur", views: 90 }] };
    const p = csvParts(D, site);
    expect(Object.keys(p)[0]).toBe("site");
    expect(p.site.rows).toContainEqual(["Configurateur ouvert", 80, 40]);
    expect(p.site.rows).toContainEqual(["Visites : Instagram", 120, null]);
    expect(p.site.rows).toContainEqual(["Page /configurateur", 90, null]);
  });
});

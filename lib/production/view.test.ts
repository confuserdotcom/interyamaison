import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { isLate } from "./steps";
import { type BoardRow, type Kind, type PieceLine, type WorkItem, STAGES, groupWork, kindOf, legacyProductionQuery, productionView, selectWork, toWork, workTotals } from "./view";

const TODAY = "2026-12-16"; // a Wednesday
const work = (o: Partial<BoardRow> = {}, kinds: Kind[] = ["mirror"]): WorkItem =>
  toWork({ id: "a", number: "C-2026-0001", status: "confirmed", due_on: null, created_at: "2026-12-01T10:00:00Z", version: 1, client_name: "Salma Berrada", steps_n: 6, done_n: 2, items_n: 1, ...o }, kinds, TODAY);
const q = (s = "") => parseView(productionView, new URLSearchParams(s));
const ids = (l: readonly WorkItem[]) => l.map((i) => i.id).join();

describe("kind of piece (CON-173)", () => {
  const CATEGORY = new Map([["neon-salam", "neons"], ["coin-priere", "sur-mesure"], ["lune", "miroirs"]]);
  const kind = (o: Partial<PieceLine>) =>
    kindOf({ order_id: "o", label: "Pièce", shape: null, spec_kind: null, query: null, config_type: null, slug: null, ...o }, (s) => CATEGORY.get(s));
  it("reads the studio's design", () => {
    expect(kind({ shape: "arch", query: "s=arch" })).toBe("mirror");
    expect(kind({ query: "type=neon&text=salam" })).toBe("neon");
    expect(kind({ spec_kind: "wallpaper" })).toBe("wallpaper");
  });
  it("reads a shop line: its 3D setting, else its product's category", () => {
    expect(kind({ config_type: "wood", slug: "lune" })).toBe("wood");
    expect(kind({ slug: "neon-salam" })).toBe("neon");
    expect(kind({ slug: "lune" })).toBe("mirror");
  });
  it("reads the words of a line typed by hand, a mirror first", () => {
    expect(kind({ label: "Miroir rond, cadre bois" })).toBe("mirror");
    expect(kind({ label: "Néon « Café »" })).toBe("neon");
    expect(kind({ label: "Tasseaux chêne" })).toBe("wood");
    expect(kind({ label: "Papier peint arches" })).toBe("wallpaper");
    expect(kind({ label: "Tableau pivoine" })).toBe("art");
  });
  it("says other when nothing tells", () => {
    expect(kind({ label: "Coin prière", slug: "coin-priere" })).toBe("other");
    expect(kind({ slug: "gone-from-the-shop" })).toBe("other");
    expect(kind({ config_type: "boat" })).toBe("other");
  });
});

describe("a row", () => {
  it("is late exactly when the board says so", () => {
    for (const status of STAGES) for (const due_on of ["2026-12-15", TODAY, null]) expect(work({ status, due_on }).promised === "overdue").toBe(isLate(due_on, TODAY, status));
  });
  it("a ready order's old date is past", () => expect(work({ status: "ready", due_on: "2026-12-01" }).promised).toBe("past"));
  it("lists each kind once, other when there is none", () => {
    expect(work({}, ["neon", "mirror", "neon"]).kinds).toEqual(["mirror", "neon"]);
    expect(work({}, []).kinds).toEqual(["other"]);
  });
});

describe("filter, sort", () => {
  const all = [
    work({ id: "late", due_on: "2026-12-10" }), work({ id: "week", due_on: "2026-12-18", status: "in_production" }, ["neon", "mirror"]),
    work({ id: "later", due_on: "2027-01-20", client_name: "Élodie" }, ["wood"]), work({ id: "none", created_at: "2026-12-05T10:00:00Z" }), work({ id: "none0" }),
  ];
  const f = (s: string) => ids(selectWork(all, q(s)));
  it("by step, promised date and kind; an order is found under each of its kinds", () => {
    expect(f("f=stage:in_production")).toBe("week");
    expect(f("f=promised:overdue,promised:week")).toBe("late,week");
    expect(f("f=promised:later")).toBe("later");
    expect(f("f=kind:neon")).toBe("week");
    expect(f("f=kind:mirror,stage:confirmed")).toBe("late,none0,none");
    expect(f("f=kind:boat")).toBe(f(""));
  });
  it("by promised date both ways, no date last; or by order date", () => {
    expect(f("")).toBe("late,week,later,none0,none");
    expect(f("sort=-due")).toBe("later,week,late,none0,none");
    expect(f("sort=-created").split(",")[0]).toBe("none");
  });
  it("searches the number and the client", () => {
    expect(f("q=elodie")).toBe("later");
    expect(f("q=0001")).toBe(f(""));
    expect(f("q=nobody")).toBe("");
  });
});

describe("sections and totals", () => {
  const all = [work({ id: "1", status: "on_hold", due_on: "2026-12-01" }), work({ id: "2", due_on: "2026-12-20" }), work({ id: "3", due_on: "2026-12-02" }), work({ id: "4", status: "ready", due_on: "2026-12-02" })];
  it("steps in the board's order, weeks in theirs, with what is late", () => {
    expect(groupWork(all, "stage").map((s) => [s.key, s.rows.length, s.late])).toEqual([["confirmed", 2, 1], ["ready", 1, 0], ["on_hold", 1, 1]]);
    expect(groupWork(all, "promised").map((s) => [s.key, s.rows.length])).toEqual([["overdue", 2], ["week", 1], ["past", 1]]);
    expect(groupWork(all, null)).toMatchObject([{ key: "all", late: 2 }]);
  });
  it("sums up the list", () => expect(workTotals(all)).toEqual({ count: 4, late: 2 }));
});

describe("links from before the views (?col=)", () => {
  it("become the same filter", () => {
    expect(q(legacyProductionQuery({ col: "late", after: "abc" })!).f).toEqual({ promised: ["overdue"] });
    for (const col of STAGES) expect(q(legacyProductionQuery({ col })!).f).toEqual({ stage: [col] });
  });
  it("an unknown one opens the whole workshop, as before; a new address is left alone", () => {
    expect(legacyProductionQuery({ col: "x" })).toBe("");
    expect(legacyProductionQuery({ f: "stage:ready" })).toBeNull();
    expect(legacyProductionQuery({ after: "abc" })).toBeNull();
  });
});

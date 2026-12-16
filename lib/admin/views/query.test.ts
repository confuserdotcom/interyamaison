import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineView, parseView, writeView, type ViewQuery } from "./query";

const clients = defineView({
  layouts: ["list", "board", "cards"],
  filters: {
    stage: z.enum(["new", "quoted", "ordered", "delivered", "follow-up", "inactive"]),
    city: z.string().regex(/^[a-z-]{1,30}$/),
  },
  sorts: ["last", "name", "spent"],
  groups: ["stage", "city"],
  defaults: { view: "list", sort: "-last", group: null },
});

const p = (s: string) => new URLSearchParams(s);

describe("view query in the URL (ADR 0007, CON-87)", () => {
  it("gives the page defaults for an empty address", () => {
    expect(parseView(clients, p(""))).toEqual({ view: "list", q: "", f: {}, sort: { key: "last", dir: "desc" }, group: null });
  });

  it("reads every part", () => {
    const v = parseView(clients, p("view=board&q=Benali&f=stage:follow-up,city:oujda&sort=name&group=stage"));
    expect(v).toEqual({
      view: "board",
      q: "Benali",
      f: { stage: ["follow-up"], city: ["oujda"] },
      sort: { key: "name", dir: "asc" },
      group: "stage",
    });
  });

  it("keeps several values of one filter, once each and sorted, as an OR", () => {
    expect(parseView(clients, p("f=stage:quoted,stage:new,stage:quoted")).f).toEqual({ stage: ["new", "quoted"] });
  });

  it("falls back part by part on bad values, never throws", () => {
    const v = parseView(clients, p("view=kanban&f=stage:lost,colour:red,city:OUJDA!,junk&sort=-price&group=colour"));
    expect(v).toEqual({ view: "list", q: "", f: {}, sort: { key: "last", dir: "desc" }, group: null });
  });

  it("uses the layout remembered for this device only when the URL has none", () => {
    expect(parseView(clients, p(""), "cards").view).toBe("cards");
    expect(parseView(clients, p("view=board"), "cards").view).toBe("board");
    expect(parseView(clients, p(""), "nope" as never).view).toBe("list");
  });

  it("ignores a layout the page does not offer", () => {
    const orders = defineView({ layouts: ["list", "board"], filters: {}, sorts: ["date"], groups: [], defaults: { view: "list", sort: "-date", group: null } });
    expect(parseView(orders, p("view=cards")).view).toBe("list");
    expect(parseView(orders, p(""), "cards").view).toBe("list");
  });

  it("trims the search and caps it", () => {
    expect(parseView(clients, p("q=%20%20Fatima%20%20")).q).toBe("Fatima");
    expect(parseView(clients, p("q=" + "a".repeat(300))).q).toHaveLength(100);
  });

  it("drops a group the board cannot use", () => {
    expect(parseView(clients, p("group=")).group).toBeNull();
  });

  it("writes only what differs from the defaults, so the plain page has a clean address", () => {
    expect(writeView(clients, parseView(clients, p("")))).toBe("");
    expect(writeView(clients, { view: "board", q: "", f: {}, sort: { key: "last", dir: "desc" }, group: "stage" })).toBe("view=board&group=stage");
  });

  it("round-trips: parse(write(x)) is x", () => {
    const x: ViewQuery = {
      view: "cards",
      q: "Salé & fils, 06",
      f: { stage: ["follow-up", "new"], city: ["oujda"] },
      sort: { key: "spent", dir: "asc" },
      group: "city",
    };
    expect(parseView(clients, p(writeView(clients, x)))).toEqual(x);
  });

  it("writes filters in a stable order, so the same view gives the same link", () => {
    const a = writeView(clients, { ...parseView(clients, p("")), f: { city: ["oujda"], stage: ["quoted", "new"] } });
    const b = writeView(clients, { ...parseView(clients, p("")), f: { stage: ["new", "quoted"], city: ["oujda"] } });
    expect(a).toBe(b);
  });

  it("keeps \"no group\" when the page groups by default (CON-133)", () => {
    const grouped = defineView({ ...clients, defaults: { view: "list", sort: "-last", group: "stage" } });
    const none = { ...parseView(grouped, p("")), group: null };
    expect(writeView(grouped, none)).toBe("group=");
    expect(parseView(grouped, p("group=")).group).toBeNull();
    expect(parseView(grouped, p("group=colour")).group).toBe("stage");
  });

  it("refuses a page set up wrong, at load time, not on a client's click", () => {
    expect(() => defineView({ layouts: ["list"], filters: {}, sorts: ["a"], groups: [], defaults: { view: "board", sort: "a", group: null } })).toThrow();
    expect(() => defineView({ layouts: ["list"], filters: {}, sorts: ["a"], groups: [], defaults: { view: "list", sort: "-b", group: null } })).toThrow();
    expect(() => defineView({ layouts: ["list"], filters: {}, sorts: ["a"], groups: ["x"], defaults: { view: "list", sort: "a", group: null } })).toThrow();
  });
});

describe("hidden columns (CON-176)", () => {
  const orders = defineView({
    layouts: ["list"], filters: { stage: z.enum(["open", "done"]) }, sorts: ["created"], groups: ["stage"],
    defaults: { view: "list", sort: "-created", group: null }, columns: ["client", "due", "created"],
  });

  it("shows every column by default, and a page without hideable columns has no `hide` at all", () => {
    expect(parseView(orders, p("")).hide).toEqual([]);
    expect(parseView(clients, p("hide=city")).hide).toBeUndefined();
  });

  it("reads the hidden ones, once each and sorted, and drops a column the page does not allow", () => {
    expect(parseView(orders, p("hide=created,due,created,number,gone")).hide).toEqual(["created", "due"]);
  });

  it("writes them only when some are hidden, and round-trips", () => {
    expect(writeView(orders, parseView(orders, p("")))).toBe("");
    const q = parseView(orders, p("hide=due,created&f=stage:open"));
    expect(writeView(orders, q)).toBe("f=stage%3Aopen&hide=created%2Cdue");
    expect(parseView(orders, p(writeView(orders, q)))).toEqual(q);
  });

  it("refuses a page that lists a column twice", () => {
    expect(() => defineView({ layouts: ["list"], filters: {}, sorts: ["a"], groups: [], defaults: { view: "list", sort: "a", group: null }, columns: ["a", "a"] })).toThrow();
  });
});


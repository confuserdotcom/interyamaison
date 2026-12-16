import { describe, expect, test } from "vitest";
import { buildClientRows, cityKey, selectClients, type ClientFacts, type ClientRecord } from "./board";

const TODAY = new Date("2026-12-09T12:00:00Z");

const client = (id: string, over: Partial<ClientRecord> = {}): ClientRecord => ({
  id,
  name: `Client ${id}`,
  phone: null,
  email: `${id}@example.test`,
  city: "Oujda",
  kind: "private",
  blocked: false,
  createdAt: "2026-01-01T10:00:00Z",
  ...over,
});

const none: ClientFacts = { requests: [], quotes: [], orders: [], shopOrders: [] };

describe("buildClientRows", () => {
  test("a client with nothing yet is inactive, last seen when the file was made, nothing spent", () => {
    const [r] = buildClientRows([client("a")], none, TODAY);
    expect(r).toMatchObject({ stage: "inactive", lastAt: "2026-01-01T10:00:00Z", spent: 0, channels: [], piece: null, orderId: null, image: null });
  });

  test("a quote sent 15 days ago with no answer is à relancer", () => {
    const facts: ClientFacts = {
      ...none,
      requests: [{ clientId: "a", status: "quoted", source: "configurator", topic: "Miroir arche", at: "2026-11-20T09:00:00Z" }],
      quotes: [{ clientId: "a", status: "sent", at: "2026-11-24T09:00:00Z" }],
    };
    const [r] = buildClientRows([client("a")], facts, TODAY);
    expect(r.stage).toBe("follow-up");
    expect(r.lastAt).toBe("2026-11-24T09:00:00Z");
    expect(r.channels).toEqual(["atelier"]);
    expect(r.piece).toBe("Miroir arche");
  });

  test("spent adds atelier orders (centimes) and web orders (MAD), never cancelled ones", () => {
    const facts: ClientFacts = {
      ...none,
      orders: [
        { id: "o1", clientId: "a", status: "delivered", agreedC: 640_000, at: "2026-10-01T09:00:00Z", deliveredAt: "2026-10-20T09:00:00Z", piece: "Miroir organique" },
        { id: "o2", clientId: "a", status: "cancelled", agreedC: 99_900, at: "2026-11-01T09:00:00Z", deliveredAt: null, piece: "Néon" },
      ],
      shopOrders: [
        { phone: "+212600000001", status: "delivered", totalC: 120000, at: "2026-11-05T09:00:00Z", piece: "Tableau pivoine", image: "/photos/tableau-pivoine.jpg" },
        { phone: "+212600000001", status: "cancelled", totalC: 80000, at: "2026-11-06T09:00:00Z", piece: "Tableau arbre", image: null },
      ],
    };
    const [r] = buildClientRows([client("a", { phone: "+212600000001" })], facts, TODAY);
    expect(r.spent).toBe(7600);
    expect(r.channels).toEqual(["atelier", "web"]);
    expect(r.stage).toBe("delivered");
    // the last piece is the newest one that was not cancelled
    expect(r).toMatchObject({ piece: "Tableau pivoine", image: "/photos/tableau-pivoine.jpg", orderId: null });
  });

  test("a web order is matched by phone, whatever way the phone was typed", () => {
    const facts: ClientFacts = {
      ...none,
      shopOrders: [{ phone: "06 00 00 00 02", status: "confirmed", totalC: 50000, at: "2026-12-01T09:00:00Z", piece: "Néon", image: null }],
    };
    const rows = buildClientRows([client("a", { phone: "+212600000002" }), client("b", { phone: "+212600000003" })], facts, TODAY);
    expect(rows.find((r) => r.id === "a")).toMatchObject({ stage: "ordered", spent: 500, channels: ["web"] });
    expect(rows.find((r) => r.id === "b")).toMatchObject({ stage: "inactive", spent: 0, channels: [] });
  });

  test("the last piece of an atelier order keeps the order id, so its photo can be found", () => {
    const facts: ClientFacts = {
      ...none,
      orders: [{ id: "o9", clientId: "a", status: "in_production", agreedC: 300_000, at: "2026-12-01T09:00:00Z", deliveredAt: null, piece: "Mur bois 3 m" }],
    };
    expect(buildClientRows([client("a")], facts, TODAY)[0]).toMatchObject({ piece: "Mur bois 3 m", orderId: "o9", stage: "ordered" });
  });
});

describe("cityKey", () => {
  test("one key for every spelling of a city; none for no city", () => {
    expect(cityKey("Oujda")).toBe("oujda");
    expect(cityKey(" OUJDA ")).toBe("oujda");
    expect(cityKey("Saïdia")).toBe("saidia");
    expect(cityKey("Ain Beni Mathar")).toBe("ain-beni-mathar");
    expect(cityKey(null)).toBe("none");
    expect(cityKey("  ")).toBe("none");
  });
});

describe("selectClients", () => {
  const rows = buildClientRows(
    [
      client("a", { name: "Fatima Benali", phone: "+212611223344", city: "Oujda", createdAt: "2026-12-01T00:00:00Z" }),
      client("b", { name: "Youssef Amrani", city: "Berkane", createdAt: "2026-11-01T00:00:00Z" }),
      client("c", { name: "Amina El Idrissi", city: null, createdAt: "2026-12-05T00:00:00Z" }),
    ],
    {
      ...none,
      orders: [{ id: "o1", clientId: "b", status: "confirmed", agreedC: 500_000, at: "2026-11-02T00:00:00Z", deliveredAt: null, piece: "Néon" }],
      shopOrders: [{ phone: "+212611223344", status: "new", totalC: 90000, at: "2026-12-02T00:00:00Z", piece: "Tableau", image: null }],
    },
    TODAY,
  );
  const q = (over: Partial<Parameters<typeof selectClients>[1]> = {}) =>
    selectClients(rows, { view: "list", q: "", f: {}, sort: { key: "last", dir: "desc" }, group: "stage", ...over }).map((r) => r.id);

  test("sorts by last activity, name or amount", () => {
    expect(q()).toEqual(["c", "a", "b"]);
    expect(q({ sort: { key: "name", dir: "asc" } })).toEqual(["c", "a", "b"]);
    expect(q({ sort: { key: "spent", dir: "desc" } })).toEqual(["b", "a", "c"]);
  });

  test("searches name, phone digits in any form, e-mail and city", () => {
    expect(q({ q: "fatima" })).toEqual(["a"]);
    expect(q({ q: "0611 22 33" })).toEqual(["a"]);
    expect(q({ q: "berk" })).toEqual(["b"]);
    expect(q({ q: "c@example" })).toEqual(["c"]);
  });

  test("filters by stage, city and channel; two values of one field mean either", () => {
    expect(q({ f: { stage: ["ordered"] } })).toEqual(["a", "b"]);
    expect(q({ f: { city: ["oujda", "none"] } })).toEqual(["c", "a"]);
    expect(q({ f: { source: ["web"] } })).toEqual(["a"]);
    expect(q({ f: { source: ["atelier"], stage: ["ordered"] } })).toEqual(["b"]);
  });
});

import { describe, expect, it } from "vitest";
import { afterFilter, decodeCursor, encodeCursor, pageOf } from "./cursor";

describe("encodeCursor / decodeCursor", () => {
  it("round-trips a date sort value and an id", () => {
    const c = { v: "2026-11-20T13:27:00.000Z", id: "8f0b2c1e-0000-4000-8000-000000000001" };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });

  it("round-trips numbers and nulls", () => {
    expect(decodeCursor(encodeCursor({ v: 295000, id: "a" }))).toEqual({ v: 295000, id: "a" });
    expect(decodeCursor(encodeCursor({ v: null, id: "a" }))).toEqual({ v: null, id: "a" });
  });

  it("is URL-safe", () => {
    expect(encodeCursor({ v: "é/+?&=", id: "x" })).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("gives null for missing, malformed or wrongly shaped input", () => {
    expect(decodeCursor(undefined)).toBeNull();
    expect(decodeCursor("")).toBeNull();
    expect(decodeCursor("not base64 !!")).toBeNull();
    expect(decodeCursor(Buffer.from("[1,2]").toString("base64url"))).toBeNull();
    expect(decodeCursor(Buffer.from('{"v":{"x":1},"id":"a"}').toString("base64url"))).toBeNull();
    expect(decodeCursor(Buffer.from('{"v":1}').toString("base64url"))).toBeNull();
    expect(decodeCursor("a".repeat(2000))).toBeNull();
  });
});

describe("pageOf", () => {
  const rows = [1, 2, 3, 4].map((n) => ({ id: `r${n}`, at: `2026-11-0${n}` }));
  const key = (r: { id: string; at: string }) => ({ v: r.at, id: r.id });

  it("returns size rows and a cursor from the last kept row when one more was fetched", () => {
    const p = pageOf(rows, 3, key);
    expect(p.rows.map((r) => r.id)).toEqual(["r1", "r2", "r3"]);
    expect(decodeCursor(p.next)).toEqual({ v: "2026-11-03", id: "r3" });
  });

  it("has no next cursor on the last page", () => {
    expect(pageOf(rows, 4, key).next).toBeNull();
    expect(pageOf([], 50, key)).toEqual({ rows: [], next: null });
  });
});

describe("afterFilter", () => {
  it("builds a descending keyset condition", () => {
    expect(afterFilter("created_at", { v: "2026-11-20T13:27:00Z", id: "abc" }, "desc")).toBe(
      'created_at.lt."2026-11-20T13:27:00Z",and(created_at.eq."2026-11-20T13:27:00Z",id.lt."abc")',
    );
  });

  it("builds an ascending keyset condition with numbers", () => {
    expect(afterFilter("total_c", { v: 500, id: "z" }, "asc")).toBe('total_c.gt."500",and(total_c.eq."500",id.gt."z")');
  });

  it("puts null sort values last in both directions", () => {
    expect(afterFilter("promised_on", { v: null, id: "q" }, "asc")).toBe('and(promised_on.is.null,id.gt."q")');
  });

  it("quotes values so filter syntax in a cursor stays literal", () => {
    const f = afterFilter("name", { v: 'x",id.neq.0,a.eq."', id: "1" }, "asc");
    expect(f).toBe('name.gt."x\\",id.neq.0,a.eq.\\"",and(name.eq."x\\",id.neq.0,a.eq.\\"",id.gt."1")');
  });

  it("admits the null tail after a non-null cursor on a nullable column", () => {
    expect(afterFilter("promised_on", { v: "2026-12-01", id: "q" }, "asc", true)).toBe(
      'promised_on.gt."2026-12-01",and(promised_on.eq."2026-12-01",id.gt."q"),promised_on.is.null',
    );
  });

  it("refuses a column name that is not a plain identifier", () => {
    expect(() => afterFilter("name,id", { v: 1, id: "1" }, "asc")).toThrow();
  });
});

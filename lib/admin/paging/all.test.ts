import { describe, expect, it } from "vitest";
import { readAll } from "./all";

const table = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));
const reader = (rows: { id: string }[], calls: number[] = []) => async (from: number, to: number) => {
  calls.push(from);
  return { data: rows.slice(from, to + 1), error: null };
};

describe("reading a whole table past the 1000-row answer", () => {
  it("stops at the first short page", async () => {
    const calls: number[] = [];
    expect(await readAll(reader(table(25), calls), 10, 50)).toEqual({ rows: table(25), failed: false, capped: false });
    expect(calls).toEqual([0, 10, 20]);
  });
  it("is empty for an empty table", async () => {
    expect(await readAll(reader([]), 10, 50)).toEqual({ rows: [], failed: false, capped: false });
  });
  it("says so when there may be more than it read", async () => {
    const r = await readAll(reader(table(60)), 10, 50);
    expect(r.rows).toHaveLength(50);
    expect(r.capped).toBe(true);
  });
  it("counts a row once when a new one pushed it onto the next page", async () => {
    const pages = [[{ id: "b" }, { id: "a" }], [{ id: "a" }]];
    expect((await readAll(async (from) => ({ data: pages[from / 2], error: null }), 2, 10)).rows).toEqual([{ id: "b" }, { id: "a" }]);
  });
  it("keeps what it has and reports a failed page", async () => {
    const r = await readAll(async (from) => (from ? { data: null, error: { message: "x" } } : { data: table(2), error: null }), 2, 10);
    expect(r).toEqual({ rows: table(2), failed: true, capped: false });
  });
});

import { describe, expect, it, vi } from "vitest";
import { readAll } from "./readAll";

const table = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
const from = (rows: { id: string }[]) => vi.fn(async (a: number, b: number) => ({ data: rows.slice(a, b + 1), error: null }));
const id = (r: { id: string }) => r.id;

describe("readAll", () => {
  it("reads a small table in one go", async () => {
    const read = from(table(3));
    expect(await readAll(read, id)).toEqual({ rows: table(3), capped: false, failed: false });
    expect(read).toHaveBeenCalledTimes(1);
  });
  it("is empty for an empty table", async () => {
    expect(await readAll(from([]), id)).toEqual({ rows: [], capped: false, failed: false });
  });
  it("goes on past 1000 rows until a short read", async () => {
    const read = from(table(2300));
    expect((await readAll(read, id)).rows).toHaveLength(2300);
    expect(read.mock.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("keeps a row once when a new one pushed it into the next read", async () => {
    const rows = table(1001);
    const read = vi.fn(async (a: number) => ({ data: a === 0 ? rows.slice(0, 1000) : [rows[999], rows[1000]], error: null }));
    expect((await readAll(read, id)).rows).toHaveLength(1001);
  });
  it("says when it stopped at the cap, and never reads past it", async () => {
    expect(await readAll(from(table(10_500)), id)).toMatchObject({ capped: true, failed: false });
    const read = from(table(60));
    const r = await readAll(read, id, { size: 20, max: 50 });
    expect(r.rows).toHaveLength(50);
    expect(r.capped).toBe(true);
    expect(read.mock.calls).toEqual([[0, 19], [20, 39], [40, 49]]);
  });
  it("a table of exactly the cap is read whole, and said to be capped since there may be more", async () => {
    expect(await readAll(from(table(50)), id, { size: 20, max: 50 })).toMatchObject({ capped: true, failed: false });
    expect(await readAll(from(table(49)), id, { size: 20, max: 50 })).toMatchObject({ capped: false, failed: false });
  });
  it("keeps what it has and reports a failed read", async () => {
    const read = vi.fn(async (a: number) => (a === 0 ? { data: table(1000), error: null } : { data: null, error: new Error("no") }));
    const r = await readAll(read, id);
    expect(r).toMatchObject({ capped: false, failed: true });
    expect(r.rows).toHaveLength(1000);
  });
});

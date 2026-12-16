import { describe, expect, it, vi } from "vitest";
import { readAll } from "./readAll";

const table = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
const from = (rows: { id: string }[]) => vi.fn(async (a: number, b: number) => ({ data: rows.slice(a, b + 1), error: null }));

describe("readAll", () => {
  it("reads a small table in one go", async () => {
    const read = from(table(3));
    expect(await readAll(read, (r) => r.id)).toEqual({ rows: table(3), capped: false, failed: false });
    expect(read).toHaveBeenCalledTimes(1);
  });
  it("goes on past 1000 rows until a short read", async () => {
    const read = from(table(2300));
    expect((await readAll(read, (r) => r.id)).rows).toHaveLength(2300);
    expect(read.mock.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("keeps a row once when a new one pushed it into the next read", async () => {
    const rows = table(1001);
    const read = vi.fn(async (a: number) => ({ data: a === 0 ? rows.slice(0, 1000) : [rows[999], rows[1000]], error: null }));
    expect((await readAll(read, (r) => r.id)).rows).toHaveLength(1001);
  });
  it("says when it stopped early or a read failed", async () => {
    expect(await readAll(from(table(10_500)), (r) => r.id)).toMatchObject({ capped: true, failed: false });
    const read = vi.fn(async (a: number) => (a === 0 ? { data: table(1000), error: null } : { data: null, error: new Error("no") }));
    const r = await readAll(read, (x) => x.id);
    expect(r).toMatchObject({ capped: false, failed: true });
    expect(r.rows).toHaveLength(1000);
  });
});

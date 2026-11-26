/**
 * Keyset paging (D6, D37). A cursor is the sort value and id of the last row shown, as base64url
 * JSON. Lists ask for size + 1 rows ordered by (column, id), nulls last, and continue "after" the
 * cursor. A bad cursor is treated as "first page", never as an error.
 */
export type SortValue = string | number | null;
export type Cursor = { v: SortValue; id: string };
export type Dir = "asc" | "desc";

const MAX_LEN = 1024;

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify({ v: c.v, id: c.id }), "utf8").toString("base64url");
}

export function decodeCursor(s: string | null | undefined): Cursor | null {
  if (!s || s.length > MAX_LEN || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const o: unknown = JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
    if (!o || typeof o !== "object" || Array.isArray(o)) return null;
    const { v, id } = o as Record<string, unknown>;
    if (typeof id !== "string" || !id || id.length > 200) return null;
    if (v !== null && typeof v !== "string" && typeof v !== "number") return null;
    if (typeof v === "string" && v.length > 300) return null;
    return { v, id };
  } catch {
    return null;
  }
}

/** keeps `size` rows of a query that fetched size + 1, and the cursor for the next page */
export function pageOf<T>(rows: T[], size: number, key: (row: T) => Cursor): { rows: T[]; next: string | null } {
  if (rows.length <= size) return { rows, next: null };
  const kept = rows.slice(0, size);
  return { rows: kept, next: encodeCursor(key(kept[kept.length - 1])) };
}

// PostgREST quoted value: wrap in double quotes, escape backslash and quote
const q = (v: string | number) => `"${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * The `or` filter for rows after `c` in (col, id) order, nulls last.
 * `nullable` adds the null tail after a non-null cursor.
 */
export function afterFilter(col: string, c: Cursor, dir: Dir, nullable = false): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(col)) throw new Error(`bad sort column: ${col}`);
  const op = dir === "asc" ? "gt" : "lt";
  if (c.v === null) return `and(${col}.is.null,id.${op}.${q(c.id)})`;
  const base = `${col}.${op}.${q(c.v)},and(${col}.eq.${q(c.v)},id.${op}.${q(c.id)})`;
  return nullable ? `${base},${col}.is.null` : base;
}

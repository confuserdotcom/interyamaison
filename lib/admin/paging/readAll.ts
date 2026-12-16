/** one Supabase read returns at most this many rows (`max_rows`) */
const CHUNK = 1000;
const MAX_CHUNKS = 10;

type Answer<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
export type ReadAll<T> = { rows: T[]; capped: boolean; failed: boolean };

/**
 * Every row of a query, read 1000 at a time, for a list whose filters and section counts must be
 * right over the whole table and not only its first page (CON-175). Most tables fit in one read.
 * `chunk` must order by something unique last (an id), or rows could shift between two reads; a
 * row that still shows up twice, because one was added meanwhile, is kept once, by `key`.
 *
 * Stops at 10 000 rows and says so in `capped`: the page must tell people, never show a wrong
 * count silently. On an error, `rows` holds what was read before it.
 */
export async function readAll<T>(chunk: (from: number, to: number) => Answer<T>, key: (row: T) => string): Promise<ReadAll<T>> {
  const rows = new Map<string, T>();
  for (let i = 0; i < MAX_CHUNKS; i++) {
    const { data, error } = await chunk(i * CHUNK, (i + 1) * CHUNK - 1);
    if (error || !data) return { rows: [...rows.values()], capped: false, failed: true };
    for (const r of data) if (!rows.has(key(r))) rows.set(key(r), r);
    if (data.length < CHUNK) return { rows: [...rows.values()], capped: false, failed: false };
  }
  return { rows: [...rows.values()], capped: true, failed: false };
}

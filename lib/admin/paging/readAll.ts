/** the most rows one list reads; past it the page says the list is cut */
export const READ_MAX = 10_000;

type Answer<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
export type ReadAll<T> = { rows: T[]; capped: boolean; failed: boolean };

/**
 * Every row of a query, for a list whose filters, section counts and totals must be right over the
 * whole table and not only its first page (CON-173, CON-174, CON-175). One Supabase answer stops at
 * 1000 rows (`max_rows`) without saying so, so this reads on, `size` rows at a time, until a short
 * read. Most tables fit in one read.
 *
 * `chunk` must order by something unique last (an id), or rows could shift between two reads; a
 * row that still shows up twice, because one was added meanwhile, is kept once, by `key`.
 *
 * Stops at `max` rows and says so in `capped`: the page must tell people, never show a wrong count
 * or total silently. On an error, `rows` holds what was read before it and `failed` is set.
 */
export async function readAll<T>(
  chunk: (from: number, to: number) => Answer<T>,
  key: (row: T) => string,
  { size = 1000, max = READ_MAX }: { size?: number; max?: number } = {},
): Promise<ReadAll<T>> {
  const rows = new Map<string, T>();
  const out = (capped: boolean, failed: boolean) => ({ rows: [...rows.values()], capped, failed });
  for (let from = 0; from < max; from += size) {
    const { data, error } = await chunk(from, Math.min(from + size, max) - 1);
    if (error || !data) return out(false, true);
    for (const r of data) if (!rows.has(key(r))) rows.set(key(r), r);
    if (data.length < Math.min(size, max - from)) return out(false, false);
  }
  return out(true, false);
}

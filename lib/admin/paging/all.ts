/**
 * Every row of a table, for a list that adds money up (CON-174). One Supabase answer stops at 1000
 * rows without saying so, and a total over part of the rows is a wrong total: this reads on until a
 * short page, and says `capped` when it stopped at `max` instead. The caller's query needs a fixed
 * order with a unique tie-breaker (the id), or pages could skip a row.
 */
export async function readAll<T extends { id: string }>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  size = 1000,
  max = 5000,
): Promise<{ rows: T[]; failed: boolean; capped: boolean }> {
  // by id: a row added while we read moves the others down, and one may come twice
  const rows = new Map<string, T>();
  for (let from = 0; from < max; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error || !data) return { rows: [...rows.values()], failed: true, capped: false };
    for (const r of data) rows.set(r.id, r);
    if (data.length < size) return { rows: [...rows.values()], failed: false, capped: false };
  }
  return { rows: [...rows.values()], failed: false, capped: true };
}

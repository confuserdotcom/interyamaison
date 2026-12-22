import "server-only";
import { supabaseService } from "@/lib/supabase/service";

/**
 * the buckets that take uploads straight from a phone or a visitor, and the review photos' two
 * (CON-411: a demo purge or a replaced photo may leave one behind)
 */
export const SWEPT = ["work", "request-files", "receipts", "review-photos", "review-photos-public"] as const;

/*
 * The gate: only the cron calls this, after its secret was checked. It takes no path from anyone:
 * the database names the files.
 */

/**
 * Removes uploads that no row points to, a day or more after they arrived
 * (an upload whose second step never happened: a lost connection, a closed
 * tab, a request never sent). The database says which files are orphans;
 * the storage API removes them, so the file and its record go together.
 * At most `limit` files per bucket per run; the hourly cron catches up.
 */
export async function sweepOrphans(limit = 200): Promise<{ removed: number; error?: string }> {
  const sb = supabaseService();
  let removed = 0;
  for (const bucket of SWEPT) {
    const { data, error } = await sb.rpc("orphan_files", { p_bucket: bucket, p_limit: limit });
    if (error) return { removed, error: `${bucket}: ${error.message}` };
    const names = (data ?? []) as string[];
    for (let i = 0; i < names.length; i += 100) {
      const chunk = names.slice(i, i + 100);
      const { data: gone, error: e } = await sb.storage.from(bucket).remove(chunk);
      if (e) return { removed, error: `${bucket}: ${e.message}` };
      removed += gone?.length ?? 0;
    }
  }
  return { removed };
}

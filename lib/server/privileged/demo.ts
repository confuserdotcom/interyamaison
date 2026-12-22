import "server-only";
import { requireCan } from "@/lib/auth/session";
import { type DemoResult, loadDemo } from "@/lib/demo/load";
import { BUCKET } from "@/lib/production/photos";
import { REVIEW_PHOTO_PUBLIC_BUCKET, REVIEW_PHOTO_RE } from "@/lib/reviewPhoto";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The practice week (Réglages, Démo).
 *
 * The gate: loading and removing ask requireCan("practice.wipe") themselves. Most of the demo is
 * written with the manager's own client; the service-role client only checks that no real client
 * uses a demo phone, sends the requests a visitor would send, sets their dates, and clears the
 * photos. The one exception is endExpiredDemo, for the scheduler: the database removes the demo
 * only once the end the manager chose has passed (CON-310 step 5), so nobody chooses for them.
 */

export async function loadDemoWeek(): Promise<DemoResult> {
  const me = await requireCan("practice.wipe");
  return loadDemo(await supabaseServer(), supabaseService(), me);
}

/** review_photos* come from 20261231000088_review_photos_purge.sql: absent before it, hence optional */
type Removed = { order_ids: string[]; visit_ids: string[]; review_photos?: string[]; review_photos_public?: string[] };

/** photos and signatures live in storage, outside purge_demo()'s transaction; the ids are the ones it removed */
export async function removeDemoFiles(removed: Removed): Promise<void> {
  await requireCan("practice.wipe");
  await clearFiles(removed);
}

/**
 * The hourly scheduler's part (app/api/cron): once the demo's end has passed, the database removes
 * every demo row, then its photos go. Returns how many orders went; 0 when the demo is not over.
 */
export async function endExpiredDemo(): Promise<number> {
  const { data, error } = await supabaseService().rpc("end_expired_demo");
  if (error) throw new Error(error.message);
  if (!data) return 0;
  const r = data as Removed & { orders: number };
  await clearFiles(r);
  return r.orders;
}

async function clearFiles(removed: Removed): Promise<void> {
  const files = supabaseService().storage.from(BUCKET);
  for (const folder of [...removed.order_ids.map((id) => `orders/${id}`), ...removed.visit_ids.map((id) => `visits/${id}`)]) {
    const { data: list } = await files.list(folder, { limit: 1000 });
    if (list?.length) await files.remove(list.map((f) => `${folder}/${f.name}`));
  }
  // the demo reviews' photos, private and public copy (CON-411); the hourly orphan sweep catches a miss
  const storage = supabaseService().storage;
  for (const [bucket, names] of [["review-photos", removed.review_photos], [REVIEW_PHOTO_PUBLIC_BUCKET, removed.review_photos_public]] as const) {
    const list = (names ?? []).filter((n) => REVIEW_PHOTO_RE.test(n));
    for (let i = 0; i < list.length; i += 100) await storage.from(bucket).remove(list.slice(i, i + 100));
  }
}

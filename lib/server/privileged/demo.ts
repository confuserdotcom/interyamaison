import "server-only";
import { requireCan } from "@/lib/auth/session";
import { type DemoResult, loadDemo } from "@/lib/demo/load";
import { BUCKET } from "@/lib/production/photos";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The practice week (Réglages, Démo).
 *
 * The gate: both functions ask requireCan("practice.wipe") themselves. Most of the demo is written
 * with the manager's own client; the service-role client only checks that no real client uses a
 * demo phone, sends the requests a visitor would send, sets their dates, and clears the photos.
 */

export async function loadDemoWeek(): Promise<DemoResult> {
  const me = await requireCan("practice.wipe");
  return loadDemo(await supabaseServer(), supabaseService(), me);
}

/** photos and signatures live in storage, outside purge_demo()'s transaction; the ids are the ones it removed */
export async function removeDemoFiles(removed: { order_ids: string[]; visit_ids: string[] }): Promise<void> {
  await requireCan("practice.wipe");
  const files = supabaseService().storage.from(BUCKET);
  for (const folder of [...removed.order_ids.map((id) => `orders/${id}`), ...removed.visit_ids.map((id) => `visits/${id}`)]) {
    const { data: list } = await files.list(folder, { limit: 1000 });
    if (list?.length) await files.remove(list.map((f) => `${folder}/${f.name}`));
  }
}

import "server-only";
import type { Figures, Settings } from "@/lib/assistant/figures";
import { supabaseService } from "@/lib/supabase/service";

/*
 * Everyone's figures, for the hourly check of what the assistant costs (CON-341).
 *
 * The gate: only the cron calls it, after its secret was checked, and what it finds goes to the
 * owner's devices alone (`push_recipients`). The page reads the same function with the person's own
 * client, so row-level security applies there.
 */
export async function assistantCostNow(now: Date): Promise<{ on: boolean; figures: Figures; settings: Settings }> {
  const db = supabaseService();
  const [sw, figures, settings] = await Promise.all([
    db.from("automations").select("enabled").eq("id", "assistant_cost").single(),
    db.rpc("assistant_figures", { p_now: now.toISOString() }),
    db.from("assistant_settings").select("person_day_cents, company_day_cents, month_cents, mad_per_usd_c").eq("id", 1).single(),
  ]);
  const error = sw.error ?? figures.error ?? settings.error;
  if (error) throw new Error(error.message);
  return { on: sw.data!.enabled, figures: figures.data as unknown as Figures, settings: settings.data! };
}

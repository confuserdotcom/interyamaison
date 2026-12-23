import "server-only";
import { supabaseService } from "@/lib/supabase/service";
import { serviceConfigured } from "./configured";

/*
 * What wakes /api/cron, and the list of its runs (CON-433, ADR 0038).
 *
 * The gate: only app/api/cron/route.ts calls these. Claiming a ticket is itself the check; a run is
 * written down only after a ticket or the secret was accepted. The database functions are closed to
 * everyone but the service role.
 */

/** true once for a ticket the database made in the last two minutes; false for anything else, or when the database does not answer */
export async function claimCronTicket(ticket: string): Promise<boolean> {
  if (!serviceConfigured()) return false;
  const { data, error } = await supabaseService().rpc("cron_claim", { p_ticket: ticket });
  if (error) console.error("[cron] ticket not checked:", error.message);
  return !error && data === true;
}

/** writes down that a run began; null when it could not be, which never stops the run */
export async function startCronRun(wokenBy: "ticket" | "secret"): Promise<number | null> {
  if (!serviceConfigured()) return null;
  const { data, error } = await supabaseService().rpc("cron_run_start", { p_by: wokenBy });
  if (error) console.error("[cron] run not recorded:", error.message);
  return error ? null : data;
}

export async function endCronRun(id: number | null, ok: boolean): Promise<void> {
  if (id === null) return;
  const { error } = await supabaseService().rpc("cron_run_end", { p_id: id, p_ok: ok });
  if (error) console.error("[cron] end of run not recorded:", error.message);
}

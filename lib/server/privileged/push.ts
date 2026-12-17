import "server-only";
import type { PushResult } from "@/lib/integrations/push";
import type { Alert } from "@/lib/push/alerts";
import type { Recipient } from "@/lib/push/notify";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The team's devices that take alerts.
 *
 * The gate: an alert is raised by what a client did, so nobody may be signed in, and a team member
 * may see only their own devices. Only lib/push/server.ts calls these; it hands the addresses to
 * the push service and shows them to nobody. pushDevicesOf() is for the person's own
 * "Envoyer un test", with the id requireCan() gave.
 */

/** the devices that want this alert (or one person's) */
export async function pushRecipients(alert: Alert, user?: string): Promise<Recipient[]> {
  const { data, error } = await supabaseService().rpc("push_recipients", { p_alert: alert, ...(user ? { p_user: user } : {}) });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** every device of one person, whatever alerts they chose */
export async function pushDevicesOf(user: string): Promise<Recipient[]> {
  const { data } = await supabaseService().from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", user);
  return data ?? [];
}

/** tells the database whether the device took the alert, so dead ones are dropped */
export async function pushResult(id: string, r: PushResult): Promise<void> {
  await supabaseService().rpc("push_result", { p_id: id, p_result: r });
}

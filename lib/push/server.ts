import "server-only";
import { type PushPayload, pushSender } from "@/lib/integrations/push";
import { supabaseService } from "@/lib/supabase/service";
import type { Alert } from "./alerts";
import { type NotifyDb, type Tally, notify } from "./notify";

export function pushDb(): NotifyDb {
  const svc = supabaseService();
  return {
    async recipients(alert, user) {
      const { data, error } = await svc.rpc("push_recipients", { p_alert: alert, ...(user ? { p_user: user } : {}) });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    async result(id, r) { await svc.rpc("push_result", { p_id: id, p_result: r }); },
    async log(row) { await svc.from("integration_events").insert({ service: "push", direction: "out", ...row }); },
  };
}

/** with this deployment's keys; nothing happens without them */
export const notifyNow = (alert: Alert, payload: PushPayload, user?: string): Promise<Tally> =>
  notify(alert, payload, { push: pushSender(), db: pushDb() }, user);

/** "Envoyer un test": to all of one person's devices, whatever alerts they chose */
export async function testNow(user: string): Promise<Tally> {
  const svc = supabaseService();
  const db: NotifyDb = { ...pushDb(), recipients: async () => (await svc.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("user_id", user)).data ?? [] };
  return notify("new_request", { title: "Interya", body: "Les notifications marchent sur cet appareil.", url: "/admin/notifications", tag: "test" }, { push: pushSender(), db });
}

import "server-only";
import { type PushPayload, pushSender } from "@/lib/integrations/push";
import { pushDevicesOf, pushRecipients, pushResult } from "@/lib/server/privileged/push";
import { logService } from "@/lib/server/privileged/serviceLog";
import type { Alert } from "./alerts";
import { type NotifyDb, type Tally, notify } from "./notify";

const db: NotifyDb = {
  recipients: pushRecipients,
  result: pushResult,
  log: (row) => logService({ service: "push", direction: "out", ...row }),
};

/** with this deployment's keys; nothing happens without them */
export const notifyNow = (alert: Alert, payload: PushPayload, user?: string): Promise<Tally> =>
  notify(alert, payload, { push: pushSender(), db }, user);

/** "Envoyer un test": to all of one person's devices, whatever alerts they chose */
export async function testNow(user: string): Promise<Tally> {
  return notify("new_request", { title: "Interya", body: "Les notifications marchent sur cet appareil.", url: "/admin/notifications", tag: "test" }, { push: pushSender(), db: { ...db, recipients: () => pushDevicesOf(user) } });
}

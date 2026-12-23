"use server";
import { revalidatePath } from "next/cache";
import { can } from "@/lib/admin/permissions/matrix";
import { pushSender } from "@/lib/integrations/push";
import { requireCan } from "@/lib/auth/session";
import { ALERTS, type Alert, isAlert } from "@/lib/push/alerts";
import { testNow } from "@/lib/push/server";
import { supabaseServer } from "@/lib/supabase/server";

export type PushState = { ok?: boolean; error?: string; seq: number };

export type NotificationsData =
  | { enabled: false }
  | {
      enabled: true;
      publicKey: string;
      devices: { id: string; label: string; created_at: string }[];
      endpoints: string[];
      prefs: Record<Alert, boolean>;
      manager: boolean;
      owner: boolean;
    };

export async function loadNotifications(): Promise<NotificationsData> {
  const me = await requireCan("team");
  const push = pushSender();
  if (!push) return { enabled: false };
  const sb = await supabaseServer();
  const [{ data: subs }, { data: prefs }] = await Promise.all([
    sb.from("push_subscriptions").select("id, endpoint, label, created_at").order("created_at"),
    sb.rpc("my_notify_prefs"),
  ]);
  const list = subs ?? [];
  return {
    enabled: true,
    publicKey: push.publicKey,
    devices: list.map((s) => ({ id: s.id, label: s.label, created_at: s.created_at })),
    endpoints: list.map((s) => s.endpoint),
    prefs: (prefs ?? {}) as Record<Alert, boolean>,
    manager: can(me.role, "reports.read"),
    owner: me.role === "owner",
  };
}

export async function subscribe(s: { endpoint: string; p256dh: string; auth: string; label: string }): Promise<{ ok: boolean }> {
  await requireCan("team");
  if (typeof s?.endpoint !== "string" || !/^https?:\/\//.test(s.endpoint)) return { ok: false };
  const { error } = await (await supabaseServer()).rpc("push_subscribe", {
    p_endpoint: s.endpoint.slice(0, 1000), p_p256dh: String(s.p256dh).slice(0, 200), p_auth: String(s.auth).slice(0, 100), p_label: String(s.label).slice(0, 60),
  });
  revalidatePath("/admin/notifications");
  return { ok: !error };
}

export async function unsubscribe(_: PushState, f: FormData): Promise<PushState> {
  await requireCan("team");
  const seq = Number(f.get("seq")) + 1;
  const { error } = await (await supabaseServer()).from("push_subscriptions").delete().eq("id", String(f.get("id")));
  revalidatePath("/admin/notifications");
  return { seq, ok: !error, error: error ? "La suppression n'a pas marché." : undefined };
}

export async function savePrefs(_: PushState, f: FormData): Promise<PushState> {
  const me = await requireCan("team");
  const seq = Number(f.get("seq")) + 1;
  const row: Record<string, unknown> = { user_id: me.id, updated_at: new Date().toISOString() };
  for (const k of Object.keys(ALERTS)) if (isAlert(k)) row[k] = f.get(k) === "on";
  const { error } = await (await supabaseServer()).from("notify_prefs").upsert(row as never);
  revalidatePath("/admin/notifications");
  return { seq, ok: !error, error: error ? "L'enregistrement n'a pas marché." : undefined };
}

export async function testPush(_: PushState, f: FormData): Promise<PushState> {
  const me = await requireCan("team");
  const seq = Number(f.get("seq")) + 1;
  const t = await testNow(me.id);
  return { seq, ok: t.sent > 0, error: t.sent > 0 ? undefined : "Aucun appareil n'a reçu le test. Activez les notifications sur cet appareil." };
}

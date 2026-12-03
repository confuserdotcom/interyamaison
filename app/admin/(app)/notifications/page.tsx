import { BellOff } from "lucide-react";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { pushSender } from "@/lib/integrations/push";
import type { Alert } from "@/lib/push/alerts";
import { supabaseServer } from "@/lib/supabase/server";
import { DeviceRow, TestButton } from "./DeviceRow";
import { PrefsForm } from "./PrefsForm";
import { PushDevice } from "./PushDevice";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const me = await requireCan("team");
  const head = (
    <header className="page-head"><div><h1>Notifications</h1><p className="meta">Les alertes de l&apos;atelier sur votre téléphone. Chacun choisit les siennes.</p></div></header>
  );
  const push = pushSender();
  if (!push) return (<>{head}<p className="card empty" data-push-off><BellOff aria-hidden="true" strokeWidth={1.75} /><span>Les notifications ne sont pas encore activées pour l&apos;atelier. Les e-mails continuent d&apos;arriver comme avant.</span></p></>);
  const sb = await supabaseServer();
  const [{ data: subs }, { data: prefs }] = await Promise.all([
    sb.from("push_subscriptions").select("id, endpoint, label, created_at, last_ok_at").order("created_at"),
    sb.rpc("my_notify_prefs"),
  ]);
  return (
    <>
      {head}
      <PushDevice publicKey={push.publicKey} endpoints={(subs ?? []).map((s) => s.endpoint)} />
      {!!subs?.length && (
        <section className="card">
          <h2>Vos appareils</h2>
          <ul className="list devices">{subs.map((s) => <DeviceRow key={s.id} id={s.id} label={s.label} since={s.created_at} />)}</ul>
          <TestButton />
        </section>
      )}
      <h2>Ce que vous recevez</h2>
      <PrefsForm prefs={(prefs ?? {}) as Record<Alert, boolean>} manager={can(me.role, "reports.read")} />
    </>
  );
}

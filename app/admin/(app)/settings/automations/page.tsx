import { adminT } from "@/lib/admin/lang-server";
import { Badge } from "@astryxdesign/core/Badge";
import { metaLook } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { AUTOMATIONS, isAutomation } from "@/lib/automations/labels";
import { emailSender } from "@/lib/integrations/email";
import { supabaseServer } from "@/lib/supabase/server";
import { AutomationForm } from "./AutomationForm";
import { RunNow } from "./RunNow";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Automatisations") };
}

export default async function Automations() {
  await requireCan("automations");
  const sb = await supabaseServer();
  const [{ data: rows }, { data: sends }] = await Promise.all([
    sb.from("automations").select("id, enabled, wait, version"),
    sb.from("automation_sends").select("key, at, ok").eq("ok", true).order("at", { ascending: false }).limit(200),
  ]);
  const last = new Map<string, string>();
  for (const s of sends ?? []) if (!last.has(s.key)) last.set(s.key, s.at);
  const mail = !!emailSender(), clock = !!process.env.CRON_SECRET;
  const order = Object.keys(AUTOMATIONS);
  const list = (rows ?? []).filter((r) => isAutomation(r.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="a-head">
        <div className="flex flex-col gap-1">
          <h2 id="a-head" className="text-base font-semibold text-[var(--color-text-primary)]">Automatisations</h2>
          <p className={metaLook}>Ce que l&apos;admin envoie tout seul. Chaque envoi part une seule fois ; une vérification a lieu chaque heure, heure d&apos;Oujda.</p>
        </div>
        {!mail && (
          <p className="rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)]" role="status" data-mail-off>
            Les e-mails ne sont pas encore branchés : rien ne part tant que la clé n&apos;est pas dans Vercel. Les listes de l&apos;accueil restent à jour.
          </p>
        )}
        {mail && !clock && (
          <p className="rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)]" role="status" data-clock-off>
            La vérification de chaque heure n&apos;est pas encore branchée (CRON_SECRET dans Vercel et GitHub). En attendant, utilisez « Envoyer maintenant ».
          </p>
        )}
        <RunNow disabled={!mail} />
      </section>
      <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-0">
        {list.map((r) => {
          const a = AUTOMATIONS[r.id as keyof typeof AUTOMATIONS];
          const at = last.get(r.id);
          return (
            <li key={r.id} data-automation-row={r.id} data-on={r.enabled} className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold text-[var(--color-text-primary)]">{a.title}</strong>
                <Badge variant={r.enabled ? "success" : "neutral"} label={r.enabled ? "Activée" : "Arrêtée"} />
              </div>
              <p className={`${metaLook} max-w-[68ch]`}>{a.text}</p>
              {r.id !== "auto_reply" && (
                <p className={metaLook} data-last-sent>{at ? `Dernier envoi : ${formatDateTime(at)}` : "Rien envoyé pour l'instant."}</p>
              )}
              <AutomationForm id={r.id as keyof typeof AUTOMATIONS} enabled={r.enabled} wait={r.wait} version={r.version} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

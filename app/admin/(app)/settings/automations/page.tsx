import { adminT } from "@/lib/admin/lang-server";
import { Badge } from "@astryxdesign/core/Badge";
import { metaLook } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { AUTOMATIONS, isAutomation } from "@/lib/automations/labels";
import { lastRun } from "@/lib/automations/wake";
import { emailSender } from "@/lib/integrations/email";
import { supabaseServer } from "@/lib/supabase/server";
import { AutomationForm } from "./AutomationForm";
import { RunNow } from "./RunNow";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Automatisations") };
}

export default async function Automations() {
  const t = await adminT();
  await requireCan("automations");
  const sb = await supabaseServer();
  const [{ data: rows }, { data: sends }, runs] = await Promise.all([
    sb.from("automations").select("id, enabled, wait, version"),
    sb.from("automation_sends").select("key, at, ok").eq("ok", true).order("at", { ascending: false }).limit(200),
    // the last one that went to its end, whoever woke it (Supabase, GitHub or Vercel)
    sb.from("cron_runs").select("started_at").eq("ok", true).order("started_at", { ascending: false }).limit(1),
  ]);
  const checked = lastRun(runs.data?.[0]?.started_at);
  const last = new Map<string, string>();
  for (const s of sends ?? []) if (!last.has(s.key)) last.set(s.key, s.at);
  const mail = !!emailSender(), clock = !!process.env.CRON_SECRET;
  const clockOff = mail && !clock && !runs.error && checked.state === "never";
  const order = Object.keys(AUTOMATIONS);
  const list = (rows ?? []).filter((r) => isAutomation(r.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-labelledby="a-head">
        <div className="flex flex-col gap-1">
          <h2 id="a-head" className="text-base font-semibold text-[var(--color-text-primary)]">{t("Automatisations")}</h2>
          <p className={metaLook}>{t("Ce que l'admin envoie tout seul. Chaque envoi part une seule fois ; les heures sont celles d'Oujda.")}</p>
        </div>
        {!mail && (
          <p className="rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)]" role="status" data-mail-off>
            {t("Les e-mails ne sont pas encore branchés : rien ne part tant que la clé n'est pas dans Vercel. Les listes de l'accueil restent à jour.")}
          </p>
        )}
        {clockOff && (
          <p className="rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)]" role="status" data-clock-off>
            {t("La vérification de chaque heure n'est pas encore branchée : sa clé manque dans Vercel et GitHub (docs/admin-setup.md). En attendant, utilisez « Envoyer maintenant ».")}
          </p>
        )}
        {runs.error ? (
          <p className={metaLook} data-last-run="unknown">{t("L'heure de la dernière vérification n'a pas pu être lue. Rechargez la page.")}</p>
        ) : checked.state === "ok" ? (
          <p className={metaLook} data-last-run="ok">{t("Dernière vérification : {date}", { date: formatDateTime(checked.at) })}</p>
        ) : !clockOff && (
          <p className="rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2.5 text-sm text-[var(--color-text-primary)]" role="status" data-last-run={checked.state}>
            {checked.state === "late"
              ? t("Dernière vérification : {date}, il y a plus d'une heure. Des envois peuvent partir en retard.", { date: formatDateTime(checked.at) })
              : t("Aucune vérification automatique n'a encore eu lieu.")}
            {mail && ` ${t("« Envoyer maintenant ce qui est dû » fait partir ce qui attend.")}`}
          </p>
        )}
        <RunNow disabled={!mail} />
      </section>
      <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-0">
        {list.map((r) => {
          const a = AUTOMATIONS[r.id as keyof typeof AUTOMATIONS];
          const at = last.get(r.id);
          return (
            <li key={r.id} data-automation-row={r.id} data-on={r.enabled} className="flex flex-col gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold text-[var(--color-text-primary)]">{t(a.title)}</strong>
                <Badge variant={r.enabled ? "success" : "neutral"} label={r.enabled ? t("Activée") : t("Arrêtée")} />
              </div>
              <p className={`${metaLook} max-w-[68ch]`}>{t(a.text)}</p>
              {r.id !== "auto_reply" && (
                <p className={metaLook} data-last-sent>{at ? t("Dernier envoi : {date}", { date: formatDateTime(at) }) : t("Rien envoyé pour l'instant.")}</p>
              )}
              <AutomationForm id={r.id as keyof typeof AUTOMATIONS} enabled={r.enabled} wait={r.wait} version={r.version} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

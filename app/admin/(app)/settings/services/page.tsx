import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { Badge } from "@astryxdesign/core/Badge";
import { metaLook } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { serviceStatus } from "@/lib/integrations/registry";
import { supabaseServer } from "@/lib/supabase/server";
import { TestEmail } from "./TestEmail";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Services externes") };
}

const NAMES: Record<string, string> = { email: fr("E-mail"), supabase: fr("Base de données"), sentry: fr("Erreurs"), whatsapp: "WhatsApp", cmi: fr("Paiement"), posthog: fr("Statistiques"), ai: fr("IA"), images: fr("Images IA"), advisor: fr("Assistant"), anthropic: fr("IA (Anthropic)"), openai: fr("IA (OpenAI)"), gemini: fr("IA (Gemini)"), higgsfield: fr("Images (Higgsfield)"), studio: fr("Studio photo") };

export default async function Services() {
  const t = await adminT();
  await requireCan("catalogue.write");
  const { data: events } = await (await supabaseServer()).from("integration_events").select("id, at, service, kind, ok, detail").order("at", { ascending: false }).limit(20);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="s-list">
        <div className="flex flex-col gap-1">
          <h2 id="s-list" className="text-base font-semibold text-[var(--color-text-primary)]">{t("Services branchés")}</h2>
          <p className={metaLook}>{t("Les clés se règlent dans Vercel, jamais ici. Un service sans clé reste éteint et le site fonctionne sans lui.")}</p>
        </div>
        <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-0">
          {serviceStatus().map((s) => (
            <li key={s.id} data-service={s.id} data-on={s.on} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold text-[var(--color-text-primary)]">{t(s.label)}</strong>
                <Badge variant={s.on ? "success" : "neutral"} label={s.on ? t("Activé") : t("Éteint, prévu à l'étape {phase}", { phase: s.phase })} />
              </div>
              {s.id === "email" && s.on && <TestEmail />}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="s-events">
        <h2 id="s-events" className="text-base font-semibold text-[var(--color-text-primary)]">{t("Derniers échanges")}</h2>
        {events?.length ? (
          <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-0">
            {events.map((e) => (
              <li key={e.id} className="flex flex-col gap-1.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="font-semibold text-[var(--color-text-primary)]">{NAMES[e.service] ? t(NAMES[e.service]) : e.service}, {e.kind === "test" ? "test" : e.kind}</strong>
                    <span className={metaLook}>{formatDateTime(e.at)}</span>
                  </span>
                  <Badge variant={e.ok ? "success" : "error"} label={e.ok ? t("Réussi") : t("Échec")} />
                </div>
                {!e.ok && <p className={metaLook}>{String((e.detail as { message?: string })?.message ?? "")}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className={metaLook}>{t("Aucun échange pour l'instant. Chaque envoi ou réception d'un service s'inscrira ici.")}</p>
        )}
      </section>
    </div>
  );
}

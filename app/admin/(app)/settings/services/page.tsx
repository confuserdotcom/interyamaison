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

const NAMES: Record<string, string> = { email: "E-mail", supabase: "Base de données", sentry: "Erreurs", whatsapp: "WhatsApp", cmi: "Paiement", posthog: "Statistiques", ai: "IA", images: "Images IA", advisor: "Assistant", anthropic: "IA (Anthropic)", openai: "IA (OpenAI)", gemini: "IA (Gemini)", higgsfield: "Images (Higgsfield)", studio: "Studio photo" };

export default async function Services() {
  await requireCan("catalogue.write");
  const { data: events } = await (await supabaseServer()).from("integration_events").select("id, at, service, kind, ok, detail").order("at", { ascending: false }).limit(20);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="s-list">
        <div className="flex flex-col gap-1">
          <h2 id="s-list" className="text-base font-semibold text-[var(--color-text-primary)]">Services branchés</h2>
          <p className={metaLook}>Les clés se règlent dans Vercel, jamais ici. Un service sans clé reste éteint et le site fonctionne sans lui.</p>
        </div>
        <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-0">
          {serviceStatus().map((s) => (
            <li key={s.id} data-service={s.id} data-on={s.on} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="font-semibold text-[var(--color-text-primary)]">{s.label}</strong>
                <Badge variant={s.on ? "success" : "neutral"} label={s.on ? "Activé" : `Éteint, prévu à l'étape ${s.phase}`} />
              </div>
              {s.id === "email" && s.on && <TestEmail />}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="s-events">
        <h2 id="s-events" className="text-base font-semibold text-[var(--color-text-primary)]">Derniers échanges</h2>
        {events?.length ? (
          <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-0">
            {events.map((e) => (
              <li key={e.id} className="flex flex-col gap-1.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="font-semibold text-[var(--color-text-primary)]">{NAMES[e.service] ?? e.service}, {e.kind === "test" ? "test" : e.kind}</strong>
                    <span className={metaLook}>{formatDateTime(e.at)}</span>
                  </span>
                  <Badge variant={e.ok ? "success" : "error"} label={e.ok ? "Réussi" : "Échec"} />
                </div>
                {!e.ok && <p className={metaLook}>{String((e.detail as { message?: string })?.message ?? "")}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className={metaLook}>Aucun échange pour l&apos;instant. Chaque envoi ou réception d&apos;un service s&apos;inscrira ici.</p>
        )}
      </section>
    </div>
  );
}

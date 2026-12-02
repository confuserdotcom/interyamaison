import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { serviceStatus } from "@/lib/integrations/registry";
import { supabaseServer } from "@/lib/supabase/server";
import { TestEmail } from "./TestEmail";

export const metadata = { title: "Services externes" };

const NAMES: Record<string, string> = { email: "E-mail", supabase: "Base de données", sentry: "Erreurs", whatsapp: "WhatsApp", cmi: "Paiement", posthog: "Statistiques", ai: "IA", images: "Images IA", advisor: "Assistant", anthropic: "IA (Anthropic)", openai: "IA (OpenAI)", gemini: "IA (Gemini)", higgsfield: "Images (Higgsfield)", studio: "Studio photo" };

export default async function Services() {
  await requireCan("catalogue.write");
  const { data: events } = await (await supabaseServer()).from("integration_events").select("id, at, service, kind, ok, detail").order("at", { ascending: false }).limit(20);
  return (
    <div className="stack">
      <section className="section" aria-labelledby="s-list">
        <div className="stack-s">
          <h2 id="s-list">Services branchés</h2>
          <p className="help">Les clés se règlent dans Vercel, jamais ici. Un service sans clé reste éteint et le site fonctionne sans lui.</p>
        </div>
        <ul className="list">
          {serviceStatus().map((s) => (
            <li key={s.id} data-service={s.id} data-on={s.on}>
              <div className="list-main">
                <strong>{s.label}</strong>
                <span className={s.on ? "pill pill-ok" : "pill"}>{s.on ? "Activé" : `Éteint, prévu à l'étape ${s.phase}`}</span>
              </div>
              {s.id === "email" && s.on && <TestEmail />}
            </li>
          ))}
        </ul>
      </section>
      <section className="section" aria-labelledby="s-events">
        <h2 id="s-events">Derniers échanges</h2>
        {events?.length ? (
          <ul className="list">
            {events.map((e) => (
              <li key={e.id}>
                <div className="list-main">
                  <span className="who">
                    <strong>{NAMES[e.service] ?? e.service}, {e.kind === "test" ? "test" : e.kind}</strong>
                    <span className="meta">{formatDateTime(e.at)}</span>
                  </span>
                  <span className={e.ok ? "pill pill-ok" : "pill pill-bad"}>{e.ok ? "Réussi" : "Échec"}</span>
                </div>
                {!e.ok && <p className="meta">{String((e.detail as { message?: string })?.message ?? "")}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Aucun échange pour l&apos;instant. Chaque envoi ou réception d&apos;un service s&apos;inscrira ici.</p>
        )}
      </section>
    </div>
  );
}

import { adminT } from "@/lib/admin/lang-server";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { PageHeader, cardLook, chipLook, chipRowLook, fieldLook, quietLook } from "@/components/admin/ui";
import { formatPhone } from "@/lib/admin/phone";
import { todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { addDays } from "@/lib/visits/plan";
import { NewVisit } from "./NewVisit";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Nouveau rendez-vous") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Sp = { q?: string; client?: string; semaine?: string; demande?: string };

/**
 * Book a measure visit or a showroom appointment from the agenda (CON-73): find the client, pick
 * which of their open requests it is for, then the same form as on the request's page. A measure
 * visit always belongs to a request (the database says so); without one, only the showroom.
 */
export default async function NewAppointment({ searchParams }: { searchParams: Promise<Sp> }) {
  const t = await adminT();
  await requireCan("sales.write");
  const sp = await searchParams;
  const week = DAY.test(sp.semaine ?? "") ? sp.semaine! : "";
  const back = week ? `/admin/calendar?semaine=${week}` : "/admin/calendar";
  const keep = week ? `&semaine=${week}` : "";
  const sb = await supabaseServer();
  const tomorrow = addDays(todayLocal(), 1);

  if (UUID.test(sp.client ?? "")) {
    const [{ data: c }, { data: team }, { data: open }] = await Promise.all([
      sb.from("clients").select("id, name, phone, city, blocked").eq("id", sp.client!).maybeSingle(),
      sb.from("profiles").select("id, full_name, active"),
      // the same rule as the request page: a lost or spam request takes no visit
      sb.from("requests").select("id, number, topic, city").eq("client_id", sp.client!).not("status", "in", "(lost,spam)")
        .order("created_at", { ascending: false }).limit(6),
    ]);
    if (c && !c.blocked) {
      const reqs = open ?? [];
      // the latest open request by default: most visits booked from the agenda are measure visits for it
      const r = sp.demande === "0" ? null : reqs.find((x) => String(x.number) === sp.demande) ?? reqs[0] ?? null;
      const pick = (n: string) => `/admin/calendar/nouveau?client=${c.id}&demande=${n}${keep}`;
      return (
        <>
          <PageHeader title={t("Nouveau rendez-vous")} subtitle={<span data-visit-client={c.id}>{t("Pour {name}", { name: c.name })}{c.phone ? `, ${formatPhone(c.phone)}` : ""}</span>} />
          <div className="flex flex-col gap-4">
            <Link className={`${quietLook} self-start`} href={`/admin/calendar/nouveau?q=${encodeURIComponent(c.name)}${keep}`}>
              <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} />{t("Autre client")}
            </Link>
            {reqs.length > 0 && (
              <nav aria-label={t("Pour quelle demande")} className={chipRowLook} data-visit-for>
                {reqs.map((x) => (
                  <Link key={x.id} className={chipLook(r?.id === x.id)} href={pick(String(x.number))} aria-current={r?.id === x.id ? "page" : undefined} data-visit-request={x.number}>
                    {t("Demande {n}", { n: x.number })}{x.topic ? `, ${x.topic}` : ""}
                  </Link>
                ))}
                <Link className={chipLook(!r)} href={pick("0")} aria-current={!r ? "page" : undefined} data-visit-request="0">{t("Sans demande")}</Link>
              </nav>
            )}
            <p className="text-sm text-[var(--color-text-secondary)]">
              {r ? t("Pour une demande : une prise de mesures chez le client ou une visite au showroom.") : t("Sans demande, une visite au showroom. Une prise de mesures se prend pour une demande.")}
            </p>
            <NewVisit
              clientId={c.id} requestId={r?.id ?? null} city={r?.city ?? c.city} back={back}
              team={(team ?? []).filter((p) => p.active).map((p) => ({ id: p.id, name: p.full_name }))}
              tomorrow={week && week > tomorrow ? week : tomorrow}
            />
          </div>
        </>
      );
    }
  }

  // the search: a name, or a phone number in any spelling (digits only are compared)
  const q = (sp.q ?? "").trim().slice(0, 60);
  const words = q.replace(/[%_,()*\\]/g, " ").trim();
  const digits = q.replace(/\D/g, "");
  let found: { id: string; name: string; phone: string | null; city: string | null; blocked: boolean }[] = [];
  let error = false;
  if (words) {
    const or = [`name.ilike.%${words}%`, ...(digits.length >= 4 ? [`phone.ilike.%${digits.slice(-9)}%`] : [])].join(",");
    const r = await sb.from("clients").select("id, name, phone, city, blocked").or(or).order("name").limit(20);
    found = r.data ?? [];
    error = !!r.error;
  }

  return (
    <>
      <PageHeader title={t("Nouveau rendez-vous")} subtitle={t("Une prise de mesures ou une visite au showroom. Pour qui ?")} />
      <div className="flex flex-col gap-4">
        <form action="/admin/calendar/nouveau" className="flex flex-wrap items-end gap-2" role="search" data-client-search>
          {week && <input type="hidden" name="semaine" value={week} />}
          <label className="flex min-w-0 flex-1 basis-64 flex-col gap-1 text-sm">
            <span>{t("Nom ou téléphone du client")}</span>
            <input name="q" type="search" defaultValue={q} autoFocus autoComplete="off" className={fieldLook} />
          </label>
          <button className={quietLook} type="submit">{t("Chercher")}</button>
        </form>

        {error ? (
          <p className="alert alert-bad" role="alert">{t("La recherche n'a pas pu se faire. Réessayez.")}</p>
        ) : !words ? null : found.length === 0 ? (
          <EmptyState
            headingLevel={2}
            title={t("Aucun client pour « {q} ».", { q })}
            description={t("Un nouveau client se crée avec sa première demande : notez-la, puis prenez rendez-vous depuis la demande.")}
            actions={<Link className={quietLook} href="/admin/requests/nouvelle" data-enter-new>{t("Noter une demande")}</Link>}

          />
        ) : (
          <ul className={`${cardLook} gap-0! p-0! divide-y divide-[var(--color-border)]`} aria-label={t("Clients trouvés")} data-client-results>
            {found.map((c) => (
              <li key={c.id}>
                {c.blocked ? (
                  <span className="flex min-h-11 flex-col justify-center px-4 py-2 text-[var(--color-text-secondary)]">
                    <span>{c.name}</span><span className="text-sm">{t("Client bloqué : pas de rendez-vous.")}</span>
                  </span>
                ) : (
                  <Link
                    href={`/admin/calendar/nouveau?client=${c.id}${keep}`}
                    className="flex min-h-11 flex-col justify-center px-4 py-2 no-underline hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 md:min-h-9"
                    data-client-pick={c.id}
                  >
                    <strong className="font-medium">{c.name}</strong>
                    <span className="text-sm text-[var(--color-text-secondary)]">{[c.phone ? formatPhone(c.phone) : null, c.city].filter(Boolean).join(", ") || t("Sans téléphone")}</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}

        <Link className={`${quietLook} self-start`} href={back}>
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} />{t("Retour à l'agenda")}
        </Link>
      </div>
    </>
  );
}

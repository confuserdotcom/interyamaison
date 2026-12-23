import { type T, LOCALE } from "@/lib/admin/i18n";
import { adminT } from "@/lib/admin/lang-server";
import {
  BarChart3, Bell, CalendarDays, FileText, Inbox, MessageCircle, Package, Phone, PhoneCall, Ruler, ShoppingBag, Star, Store,
  Truck, Wrench, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { TZ } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { pushSender } from "@/lib/integrations/push";
import { toE164, waDigits } from "@/lib/admin/phone";
import type { Bucket, TaskKind } from "@/lib/admin/today";
import { type Row, loadToday } from "@/lib/admin/todayLoad";
import { fr } from "@/lib/admin/i18n/core";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../Alert";
import { RemindersCard } from "./reminders/RemindersCard";
import { GuideCard } from "./GuideCard";
import { factsFor, guideFor, parseOnboarding } from "@/lib/admin/guide";
import { readGuideFacts } from "@/lib/admin/guideFacts";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Aujourd'hui") };
}

const today = (t: T) => {
  const s = new Intl.DateTimeFormat(LOCALE[t.lang], { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s[0].toUpperCase() + s.slice(1);
};

const ICON: Record<TaskKind, LucideIcon> = {
  request: Inbox, callback: PhoneCall, quote: FileText, shop: ShoppingBag, delivery: Truck, sav: Wrench, review: Star, stock: Package,
};
const AGENDA_ICON = { measure: Ruler, showroom: Store, delivery: Truck } as const;
// shown through t()
const HEADING: Record<Bucket, string> = { late: fr("En retard"), today: fr("Aujourd'hui"), soon: fr("Bientôt") };

/**
 * Today (CON-40): one ranked list of what waits on the atelier (late, due today, soon), with a
 * call and a WhatsApp button on the rows about a client, and above it the day's agenda (visits
 * and deliveries, in order). It replaces nine cards of equal weight.
 */
export default async function Today({ searchParams }: { searchParams: Promise<{ refuse?: string }> }) {
  const t = await adminT();
  const me = await requireCan("team");
  const { refuse } = await searchParams;
  const sb = await supabaseServer();
  const { rows, groups, more, agenda, unanswered, visitsToday, tripsToday, savOpen, toRemind, atelier, place } = await loadToday(sb, t);

  // until this person has a device for alerts, a hint to turn them on
  const pushOn = !!pushSender();
  const hasDevice = pushOn && ((await (await supabaseServer()).from("push_subscriptions").select("id", { count: "exact", head: true })).count ?? 0) > 0;

  // the set-up guide (CON-310), until the person hides it; "*" so a database without the column yet still answers
  const { data: prefRow } = await sb.from("admin_prefs").select("*").eq("user_id", me.id).maybeSingle();
  const onboarding = parseOnboarding((prefRow as { onboarding?: unknown } | null)?.onboarding);
  const guideHidden = onboarding.guideHidden;
  const guide = guideHidden ? null : guideFor(me.role, await readGuideFacts(sb, factsFor(me.role)));

  const total = rows.length + Math.max(0, more);
  const lateCount = groups.find((x) => x.bucket === "late")?.rows.length ?? 0;

  return (
    <>
      {refuse && <Alert kind="bad">{t("Votre rôle n’ouvre pas cette page. Demandez au propriétaire si vous en avez besoin.")}</Alert>}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("Bonjour {name}", { name: me.name.split(" ")[0] })}</h1>
          <p className="mt-1 text-[var(--color-text-secondary)]" data-today>
            {today(t)}
            <span className="sr-only">, </span>
            <span className="ms-2" aria-live="polite">
              {total === 0 ? t("· rien ne vous attend")
                : lateCount ? t.n(total, "· {n} chose à faire, dont {late} en retard", "· {n} choses à faire, dont {late} en retard", { late: lateCount })
                : t.n(total, "· {n} chose à faire", "· {n} choses à faire")}
            </span>
          </p>
        </div>
        {can(me.role, "reports.read") && (
          <Link className="btn btn-quiet btn-small" href="/admin/dashboard" data-dashboard-link>
            <BarChart3 aria-hidden="true" strokeWidth={1.75} />{t("Tableau de bord")}
          </Link>
        )}
      </header>

      {guide && <GuideCard guide={guide} toured={onboarding.seen.includes("tour:journee")} />}

      {pushOn && !hasDevice && (
        <p className="card hint" data-push-hint>
          <Bell aria-hidden="true" strokeWidth={1.75} />
          <span>{t("Recevez les nouvelles demandes sur votre téléphone.")} <Link className="link" href="/admin/notifications">{t("Activer les notifications")}</Link></span>
        </p>
      )}

      <section aria-labelledby="t-agenda" data-today-visits={visitsToday} data-today-deliveries={tripsToday}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="t-agenda" className="text-base font-semibold">{t("Agenda du jour")}</h2>
          <Link className="link inline-flex min-h-11 items-center" href="/admin/calendar" data-to-calendar>{t("Agenda de la semaine")}</Link>
        </div>
        {agenda.length ? (
          <ol className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {agenda.map((a) => {
              const I = AGENDA_ICON[a.icon];
              return (
              <li key={a.key} className="w-64 shrink-0 snap-start">
                <Link href={a.href} {...a.hook}
                  className="flex h-full min-h-16 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-3 transition-colors hover:border-[var(--color-border-emphasized)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2">
                  <I aria-hidden="true" strokeWidth={1.75} size={18} className="mt-0.5 shrink-0 text-[var(--color-icon-secondary)]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold tabular-nums">{a.time}</span>
                    <span className="block truncate">{a.who}</span>
                    <span className="block truncate text-sm text-[var(--color-text-secondary)]">{a.what}</span>
                  </span>
                </Link>
              </li>
              );
            })}
          </ol>
        ) : (
          <p className="flex items-center gap-2 text-[var(--color-text-secondary)]">
            <CalendarDays aria-hidden="true" strokeWidth={1.75} size={18} />
            {t("Aucun rendez-vous ni livraison aujourd'hui.")}
          </p>
        )}
      </section>

      <section aria-labelledby="t-todo" data-unanswered-card={unanswered} {...(savOpen ? { "data-sav-open": savOpen } : {})}>
        <h2 id="t-todo" className="sr-only">{t("À faire")}</h2>
        {groups.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-[var(--color-border)] px-6 py-10 text-center">
            <Inbox aria-hidden="true" strokeWidth={1.5} size={28} className="text-[var(--color-icon-secondary)]" />
            <p className="font-semibold">{t("Rien ne vous attend.")}</p>
            {can(me.role, "sales.read") ? (
              <>
                <p className="text-[var(--color-text-secondary)]">{t("Les nouvelles demandes et les rappels apparaîtront ici.")}</p>
                <Link className="link inline-flex min-h-11 items-center" href="/admin/requests">{t("Ouvrir la boîte de réception")}</Link>
              </>
            ) : (
              // the inbox would refuse the artisan: their work is in the workshop (CON-324)
              <Link className="link inline-flex min-h-11 items-center" href="/admin/production">{t("Voir les pièces à fabriquer")}</Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
            {groups.map((gr) => (
              <div key={gr.bucket} data-bucket={gr.bucket}>
                <h3 className={`mb-1 flex items-center gap-2 text-sm font-semibold ${gr.bucket === "late" ? "text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
                  {t(HEADING[gr.bucket])}
                  <span className="rounded-full bg-[var(--color-background-muted)] px-2 text-xs leading-5 tabular-nums text-[var(--color-text-primary)]">{gr.rows.length}</span>
                </h3>
                <ul data-stagger className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]">
                  {gr.rows.map((r) => <TodoRow key={r.key} r={r} t={t} />)}
                </ul>
              </div>
            ))}
            {more > 0 && (
              <Link className="link inline-flex min-h-11 items-center" href="/admin/requests?f=status:new">
                {t.n(more, "Et {n} autre demande sans réponse dans la boîte de réception", "Et {n} autres demandes sans réponse dans la boîte de réception")}
              </Link>
            )}
          </div>
        )}
      </section>

      <RemindersCard rows={toRemind} atelier={atelier} place={place} />
    </>
  );
}

function TodoRow({ r, t }: { r: Row; t: T }) {
  const I = ICON[r.kind];
  const e164 = r.phone ? toE164(r.phone) : null;
  const act = "flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--color-icon-secondary)] transition hover:bg-[var(--color-overlay-hover)] hover:text-[var(--color-icon-primary)] active:scale-95";
  return (
    <li className="flex items-center gap-1 pe-2">
      <Link href={r.href} {...r.hook}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${r.late ? "bg-[var(--color-error-muted)] text-[var(--color-icon-error)]" : "bg-[var(--color-background-muted)] text-[var(--color-icon-secondary)]"}`}>
          <I aria-hidden="true" strokeWidth={1.75} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          {/* a phone wraps: cut off, the number of the request was the part that went missing */}
          <span className="block font-semibold max-sm:[overflow-wrap:anywhere] sm:truncate">{r.who}</span>
          <span className="block text-sm max-sm:[overflow-wrap:anywhere] sm:truncate text-[var(--color-text-secondary)]">{r.what}</span>
        </span>
        {r.when && (
          <span className={`hidden shrink-0 text-sm tabular-nums sm:block ${r.late ? "font-semibold text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
            {r.when}
          </span>
        )}
      </Link>
      {e164 && (
        <>
          <a className={act} href={`tel:${e164}`} aria-label={t("Appeler {who}", { who: r.who })} data-quick="call">
            <Phone aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
          <a className={act} href={`https://wa.me/${waDigits(e164)}`} target="_blank" rel="noopener" aria-label={t("WhatsApp à {who}", { who: r.who })} data-quick="wa">
            <MessageCircle aria-hidden="true" strokeWidth={1.75} size={18} />
          </a>
        </>
      )}
    </li>
  );
}

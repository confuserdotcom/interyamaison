import Link from "next/link";
import { Badge } from "@astryxdesign/core/Badge";
import { cardLook, chipLook, chipRowLook, linkLook, metaLook, quietLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { ACTION, HISTORY_COLS, RECORD, VIA_TAG, recordHref, recordName, type HistoryRow } from "@/lib/admin/history";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { formatDateTime } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Historique") };
}

const PAGE = 50;
const FILTERS = { screen: fr("À l'écran"), assistant: fr("Assistant") } as const;
type Filter = keyof typeof FILTERS;

/**
 * Who changed what, when and how, newest first (CON-332). The database lets only the owner and the
 * manager read it. `via` is what the change said of itself: shown and filtered on, never trusted.
 */
export default async function History({ searchParams }: { searchParams: Promise<{ via?: string; after?: string }> }) {
  const t = await adminT();
  await requireCan("automations");
  const sp = await searchParams;
  const via = sp.via && Object.hasOwn(FILTERS, sp.via) ? (sp.via as Filter) : null;
  // ids only grow, so the last one shown is the whole cursor
  const last = Number(decodeCursor(sp.after)?.id);
  const paged = Number.isSafeInteger(last) && last > 0;

  const sb = await supabaseServer();
  let q = sb.from("activity").select(HISTORY_COLS);
  if (via) q = q.eq("via", via);
  if (paged) q = q.lt("id", last);
  const { data, error } = await q.order("id", { ascending: false }).limit(PAGE + 1).overrideTypes<HistoryRow[], { merge: false }>();
  if (error) console.error("[history] list", error);
  const page = pageOf(data ?? [], PAGE, (r) => ({ v: null, id: String(r.id) }));

  const actors = [...new Set(page.rows.flatMap((r) => (r.actor ? [r.actor] : [])))];
  const people = actors.length ? await sb.from("profiles").select("id, full_name").in("id", actors) : { data: [] };
  const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));

  const href = (v: Filter | null, after?: string) => {
    const s = new URLSearchParams({ ...(v ? { via: v } : {}), ...(after ? { after } : {}) }).toString();
    return `/admin/settings/history${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <p className={metaLook}>{t("Chaque ajout, modification et suppression : qui, quand, et si c'est l'assistant qui l'a fait.")}</p>
      <nav aria-label={t("Filtrer l'historique")} className={chipRowLook}>
        <Link className={chipLook(!via)} href={href(null)} aria-current={via ? undefined : "page"} data-history-filter="all">{t("Tout")}</Link>
        {(Object.keys(FILTERS) as Filter[]).map((v) => (
          <Link key={v} className={chipLook(v === via)} href={href(v)} aria-current={v === via ? "page" : undefined} data-history-filter={v}>{t(FILTERS[v])}</Link>
        ))}
      </nav>

      {error ? (
        <p className="alert alert-bad" role="alert">{t("La liste n'a pas pu être lue. Rechargez la page.")}</p>
      ) : page.rows.length === 0 ? (
        <p className={cardLook} data-history-empty>
          {paged ? t("Rien de plus ancien.") : via === "assistant" ? t("L'assistant n'a encore rien changé.") : t("Aucun changement pour l'instant.")}
        </p>
      ) : (
        <ul className={cn(cardLook, "gap-0 divide-y divide-[var(--color-border)] py-0")} data-history>
          {page.rows.map((r) => {
            const name = recordName(r), to = recordHref(r), tag = VIA_TAG[r.via];
            return (
              <li key={r.id} className="flex flex-col gap-1 py-3 md:flex-row md:items-baseline md:justify-between md:gap-6" data-history-row={r.id} data-via={r.via}>
                <div className="min-w-0">
                  <p className="m-0 [overflow-wrap:anywhere]">
                    <span className="font-medium">{t(RECORD[r.table_name] ?? r.table_name)}</span>
                    {name && <> {to ? <Link className={`${linkLook} max-md:inline-flex max-md:min-h-11 max-md:items-center`} href={to}>{name}</Link> : name}</>}
                  </p>
                  <p className={`${metaLook} m-0 flex flex-wrap items-center gap-x-2 gap-y-1`}>
                    <span>{t(ACTION[r.action] ?? r.action)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.actor ? names.get(r.actor) ?? t("Ancien membre") : t("Le site ou un client")}</span>
                    {tag && <span data-via-tag><Badge variant="info" label={t(tag)} /></span>}
                  </p>
                </div>
                <time className={`${metaLook} shrink-0 tabular-nums`} dateTime={r.at}>{formatDateTime(r.at)}</time>
              </li>
            );
          })}
        </ul>
      )}

      {(paged || page.next) && (
        <nav aria-label={t("Pages")} className="flex flex-wrap gap-2">
          {paged && <Link className={quietLook} href={href(via)}>{t("Début de la liste")}</Link>}
          {page.next && <Link className={quietLook} href={href(via, page.next)} data-history-next>{t("Suivants")}</Link>}
        </nav>
      )}
    </>
  );
}

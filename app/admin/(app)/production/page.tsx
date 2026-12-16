import { adminT } from "@/lib/admin/lang-server";
import type { T } from "@/lib/admin/i18n";
import Link from "next/link";
import { Badge } from "@astryxdesign/core/Badge";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { PageHeader, cardLook, chipLook, chipRowLook, quietLook } from "@/components/admin/ui";
import { afterFilter, decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { BOARD, isLate } from "@/lib/production/steps";
import { supabaseServer } from "@/lib/supabase/server";
import { BoardBulk, CardBox, type MovableCard } from "./BoardBulk";
import { BoardMove } from "./BoardMove";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Atelier") };
}

const PER_COLUMN = 12;
const PAGE = 50;
const COLS = "id, number, status, due_on, created_at, version, client_name, steps_n, done_n, items_n";
/** still in the workshop: the stages where a promised date can go by */
const OPEN = ["confirmed", "in_production", "on_hold"] as const;

type Sp = { col?: string; after?: string };
type Col = (typeof BOARD)[number];
type Row = { id: string | null; number: string | null; status: string | null; due_on: string | null; version: number | null; client_name: string | null; steps_n: number | null; done_n: number | null; items_n: number | null };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/**
 * The workshop: one list per stage, oldest promised date first, so what is late leads each
 * stage; 12 rows per stage (D6). The chips narrow to one stage, or to what is late across the
 * workshop, as a paged list of 50 (CON-73).
 */
export default async function Production({ searchParams }: { searchParams: Promise<Sp> }) {
  const t = await adminT();
  await requireCan("production.work");
  const sp = await searchParams;
  const sb = await supabaseServer();
  const today = todayLocal();
  const lateOnly = sp.col === "late";
  const only = BOARD.find((c) => c.status === sp.col);
  const cur = only || lateOnly ? decodeCursor(sp.after) : null;

  // one query per stage: the first rows and the stage's count (counts feed the chips too)
  const stages = await Promise.all(
    BOARD.map(async (col) => {
      const shown = !lateOnly && (!only || only === col);
      let q = sb.from("production_board").select(COLS, { count: "exact", head: !shown }).eq("status", col.status);
      if (!shown) {
        const { count, error } = await q;
        return { col, rows: [] as Row[], next: null, count: count ?? 0, error, shown };
      }
      if (cur) q = q.or(afterFilter("due_on", cur, "asc", true));
      const { data, count, error } = await q
        .order("due_on", { ascending: true, nullsFirst: false }).order("id", { ascending: true })
        .limit((only ? PAGE : PER_COLUMN) + 1);
      const page = pageOf((data ?? []) as Row[], only ? PAGE : PER_COLUMN, (r) => ({ v: r.due_on, id: r.id! }));
      return { col, rows: page.rows, next: page.next, count: count ?? 0, error, shown };
    }),
  );
  const lateList = lateOnly ? await loadLate(sb, today, cur) : null;
  const late = lateList ? lateList.count : await countLate(sb, today);
  const failed = stages.some((s) => s.error) || !!lateList?.error;
  const total = stages.reduce((n, s) => n + s.count, 0);
  const hold = stages.find((s) => s.col.status === "on_hold")!.count;
  // the cards that can move on, top to bottom, for ticking several at once (CON-92)
  const movable: MovableCard[] = stages.flatMap(({ col, rows }) =>
    col.next ? rows.map((o) => ({ id: o.id!, number: o.number!, client: o.client_name ?? "", version: o.version!, from: col.status, due: o.due_on ?? "" })) : [],
  );

  const here = lateOnly ? "late" : only?.status ?? "";
  const chips = [
    { v: "", label: t("Tout"), n: total },
    ...(late ? [{ v: "late", label: t("En retard"), n: late }] : []),
    ...stages.filter((s) => s.col.status !== "on_hold" || s.count > 0).map((s) => ({ v: s.col.status as string, label: t(s.col.label), n: s.count })),
  ];
  const title = lateOnly ? `${t("Atelier")} · ${t("En retard")}` : only ? `${t("Atelier")} · ${t(only.label)}` : t("Atelier");
  const onlyN = only ? stages.find((s) => s.col === only)!.count : 0;
  const subtitle = lateOnly ? t.n(late, "{n} commande en retard", "{n} commandes en retard")
    : only ? t.n(onlyN, "{n} commande", "{n} commandes")
    : total ? `${t.n(total, "{n} commande à l'atelier", "{n} commandes à l'atelier")}${late ? `, ${t("{n} en retard", { n: late })}` : ""}` : t("Rien à l'atelier");

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {total > 0 && (
        <nav aria-label={t("Étape")} className={`${chipRowLook} pb-4`} data-stage-chips>
          {chips.map((c) => (
            <Link key={c.v} className={chipLook(here === c.v)} href={c.v ? `/admin/production?col=${c.v}` : "/admin/production"}
              aria-current={here === c.v ? "page" : undefined} data-stage-chip={c.v || "all"}>
              {c.label}<span className={`tabular-nums ${c.v === "late" ? "text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>{c.n}</span>
            </Link>
          ))}
        </nav>
      )}
      {failed ? (
        <p className="alert alert-bad" role="alert">{t("L'atelier n'a pas pu être lu. Rechargez la page.")}</p>
      ) : total === 0 ? (
        <EmptyState headingLevel={2} title={t("Aucune commande à fabriquer.")} description={t("Un devis accepté arrive ici, dans « À lancer ».")} />
      ) : lateList ? (
        <div className="flex flex-col gap-6">
          {lateList.rows.length === 0
            ? <EmptyState headingLevel={2} title={t("Rien en retard.")} description={t("Une commande dont la date promise est passée s'affiche ici.")} />
            : <Section id="late" label={t("En retard")} count={late} tone="error" t={t}>{lateList.rows.map((o) => <Item key={o.id} o={o} col={BOARD.find((c) => c.status === o.status)!} today={today} t={t} />)}</Section>}
          {lateList.next && <More href={`/admin/production?col=late&after=${lateList.next}`} t={t} />}
        </div>
      ) : (
        <BoardBulk cards={movable}>
        <div className="flex flex-col gap-6" data-board>
          {stages.filter((s) => s.shown).map(({ col, rows, count, next }) => {
            if (!only && col.status === "on_hold" && hold === 0) return null;
            return (
              <Section key={col.status} id={col.status} label={t(col.label)} count={count} t={t}
                footer={!only && count > rows.length
                  ? <Link className={`${quietLook} self-start`} href={`/admin/production?col=${col.status}`} data-board-more={col.status}>{t("Voir les {n} commandes", { n: count })}</Link>
                  : only && next ? <More href={`/admin/production?col=${col.status}&after=${next}`} t={t} /> : null}>
                {rows.length === 0 ? null : rows.map((o) => <Item key={o.id} o={o} col={col} today={today} t={t} />)}
              </Section>
            );
          })}
        </div>
        </BoardBulk>
      )}
    </>
  );
}

function Section({ id, label, count, tone, footer, children, t }: { id: string; label: string; count: number; tone?: "error"; footer?: React.ReactNode; children: React.ReactNode; t: T }) {
  const empty = !children || (Array.isArray(children) && children.length === 0);
  return (
    <section className="flex flex-col gap-1" aria-labelledby={`col-${id}`} data-col={id}>
      <h2 id={`col-${id}`} className={`flex items-baseline gap-2 px-3 text-xs font-semibold tracking-wide uppercase ${tone === "error" ? "text-[var(--color-text-error)]" : "text-[var(--color-text-secondary)]"}`}>
        {label}<span className="font-normal tabular-nums">{count}</span>
      </h2>
      {empty ? <p className="px-3 text-sm text-[var(--color-text-secondary)]">{t("Aucune.")}</p>
        : <ul className={`${cardLook} gap-0! divide-y divide-[var(--color-border)] p-0!`}>{children}</ul>}
      {footer}
    </section>
  );
}

const More = ({ href, t }: { href: string; t: T }) => <Link className={`${quietLook} self-start`} href={href} data-board-next>{t("Suivantes")}</Link>;

/** one order, one line on a computer: who, how far along, when it was promised, the next move */
function Item({ o, col, today, t }: { o: Row; col: Col; today: string; t: T }) {
  const red = isLate(o.due_on, today, o.status!);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 has-[.board-box_input:checked]:bg-[var(--color-background-muted)]" data-card={o.number} data-late={red ? "1" : undefined}>
      {col.next && <CardBox id={o.id!} />}
      <Link href={`/admin/orders/${o.number}`}
        className="flex min-h-11 min-w-0 flex-1 basis-48 flex-col justify-center rounded-lg no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 md:min-h-9">
        <strong className="truncate font-semibold">{o.client_name}</strong>
        <span className="truncate text-sm text-[var(--color-text-secondary)]">{o.number}{o.items_n! > 1 ? `, ${t("{n} miroirs", { n: o.items_n! })}` : ""}</span>
      </Link>
      {o.steps_n! > 0 && (
        <span className="flex w-36 items-center gap-2 text-sm text-[var(--color-text-secondary)] tabular-nums max-sm:flex-1">
          <progress className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-[var(--color-background-muted)] [&::-webkit-progress-value]:bg-[var(--color-accent)] [&::-moz-progress-bar]:bg-[var(--color-accent)]"
            max={o.steps_n!} value={o.done_n!} aria-label={t("{done} étapes faites sur {n}", { done: o.done_n!, n: o.steps_n! })} />
          <span data-progress={`${o.done_n}/${o.steps_n}`}>{o.done_n}/{o.steps_n}</span>
        </span>
      )}
      <span className="flex w-40 items-center gap-2 text-sm max-sm:flex-1">
        {o.due_on
          ? red ? <Badge variant="error" label={t("Promise le {date}", { date: formatDay(o.due_on) })} /> : <span className="text-[var(--color-text-secondary)]">{t("Promise le {date}", { date: formatDay(o.due_on) })}</span>

          : <span className="text-[var(--color-text-secondary)]">{t("Sans date")}</span>}
        {red && <span className="sr-only">{t("En retard")}</span>}
      </span>
      <span className="flex w-36 justify-end max-sm:w-auto">
        {col?.next && <BoardMove id={o.id!} version={o.version!} next={col.next} due={o.due_on ?? ""} label={col.move!} />}
      </span>
    </li>
  );
}

/** late orders across the whole workshop, not only the rows shown */
async function countLate(sb: Sb, today: string) {
  const { count } = await sb.from("production_board").select("id", { count: "exact", head: true }).in("status", OPEN).lt("due_on", today);
  return count ?? 0;
}

/** "En retard": every late order, oldest promise first, 50 a page */
async function loadLate(sb: Sb, today: string, cur: ReturnType<typeof decodeCursor>) {
  let q = sb.from("production_board").select(COLS, { count: "exact" }).in("status", OPEN).lt("due_on", today);
  if (cur) q = q.or(afterFilter("due_on", cur, "asc", true));
  const { data, count, error } = await q.order("due_on", { ascending: true }).order("id", { ascending: true }).limit(PAGE + 1);
  const page = pageOf((data ?? []) as Row[], PAGE, (r) => ({ v: r.due_on, id: r.id! }));
  return { rows: page.rows, next: page.next, count: count ?? 0, error };
}

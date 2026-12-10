import { Hammer } from "lucide-react";
import Link from "next/link";
import { afterFilter, decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireCan } from "@/lib/auth/session";
import { BOARD, isLate } from "@/lib/production/steps";
import { supabaseServer } from "@/lib/supabase/server";
import { BoardBulk, CardBox, type MovableCard } from "./BoardBulk";
import { BoardMove } from "./BoardMove";

export const metadata = { title: "Atelier" };

const PER_COLUMN = 12;
const PAGE = 50;
const COLS = "id, number, status, due_on, created_at, version, client_name, steps_n, done_n, items_n";

type Sp = { col?: string; after?: string };
type Col = (typeof BOARD)[number];
type Row = { id: string | null; number: string | null; status: string | null; due_on: string | null; version: number | null; client_name: string | null; steps_n: number | null; done_n: number | null; items_n: number | null };

/**
 * The workshop board: one column per stage, oldest promised date first, 12 cards per column
 * (D6). "Voir tout" opens one stage as a paged list, 50 at a time.
 */
export default async function Production({ searchParams }: { searchParams: Promise<Sp> }) {
  await requireCan("production.work");
  const sp = await searchParams;
  const sb = await supabaseServer();
  const today = todayLocal();
  const only = BOARD.find((c) => c.status === sp.col);

  // one query per stage: the first cards and the stage's count
  const stages = await Promise.all(
    (only ? [only] : BOARD).map(async (col) => {
      let q = sb.from("production_board").select(COLS, { count: "exact" }).eq("status", col.status);
      const cur = only ? decodeCursor(sp.after) : null;
      if (cur) q = q.or(afterFilter("due_on", cur, "asc", true));
      const { data, count, error } = await q
        .order("due_on", { ascending: true, nullsFirst: false }).order("id", { ascending: true })
        .limit((only ? PAGE : PER_COLUMN) + 1);
      const page = pageOf((data ?? []) as Row[], only ? PAGE : PER_COLUMN, (r) => ({ v: r.due_on, id: r.id! }));
      return { col, rows: page.rows, next: page.next, count: count ?? 0, error };
    }),
  );
  const failed = stages.some((s) => s.error);
  const total = stages.reduce((n, s) => n + s.count, 0);
  const late = await countLate(sb, today);
  // the cards that can move on, top to bottom and left to right, for ticking several at once
  const movable: MovableCard[] = stages.flatMap(({ col, rows }) =>
    col.next ? rows.map((o) => ({ id: o.id!, number: o.number!, client: o.client_name ?? "", version: o.version!, from: col.status, due: o.due_on ?? "" })) : [],
  );

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{only ? `Atelier · ${only.label}` : "Atelier"}</h1>
          <p className="meta">
            {only ? `${total} commande${total > 1 ? "s" : ""}` : total ? `${total} commande${total > 1 ? "s" : ""} à l'atelier` : "Rien à l'atelier"}
            {!only && late ? `, ${late} en retard` : ""}
          </p>
        </div>
        {only && <Link className="btn btn-small" href="/admin/production">Tout le tableau</Link>}
      </header>
      {failed ? (
        <p className="alert alert-bad" role="alert">Le tableau n&apos;a pas pu être lu. Rechargez la page.</p>
      ) : total === 0 ? (
        <p className="card empty">
          <Hammer aria-hidden="true" strokeWidth={1.75} />
          <span>Aucune commande à fabriquer. Un devis accepté arrive ici, dans « À lancer ».</span>
        </p>
      ) : (
        <BoardBulk cards={movable}>
        <div className={only ? "board board-one" : "board"}>
          {stages.map(({ col, rows, count, next }) => {
            if (!only && col.status === "on_hold" && count === 0) return null;
            return (
              <section key={col.status} className="board-col" aria-labelledby={`col-${col.status}`} data-col={col.status}>
                <h2 id={`col-${col.status}`}>{col.label}<span className="meta">{count}</span></h2>
                {rows.length === 0 ? <p className="meta">Aucune.</p> : (
                  <ul className="board-cards">
                    {rows.map((o) => <Card key={o.id} o={o} col={col} today={today} />)}
                  </ul>
                )}
                {!only && count > rows.length && (
                  <Link className="link board-more" href={`/admin/production?col=${col.status}`} data-board-more={col.status}>
                    Voir les {count} commandes
                  </Link>
                )}
                {only && next && (
                  <Link className="btn btn-small board-more" href={`/admin/production?col=${col.status}&after=${next}`} data-board-next>
                    Suivantes
                  </Link>
                )}
              </section>
            );
          })}
        </div>
        </BoardBulk>
      )}
    </>
  );
}

function Card({ o, col, today }: { o: Row; col: Col; today: string }) {
  const red = isLate(o.due_on, today, o.status!);
  return (
    <li className="board-card" data-card={o.number} data-late={red ? "1" : undefined}>
      {col.next && <CardBox id={o.id!} />}
      <Link className="board-link" href={`/admin/orders/${o.number}`}>
        <strong>{o.client_name}</strong>
        <span className="meta">{o.number}{o.items_n! > 1 ? `, ${o.items_n} miroirs` : ""}</span>
      </Link>
      {o.steps_n! > 0 && (
        <>
          <progress className="work-bar" max={o.steps_n!} value={o.done_n!} aria-label={`${o.done_n} étapes faites sur ${o.steps_n}`} />
          <span className="meta" data-progress={`${o.done_n}/${o.steps_n}`}>{o.done_n} étape{o.done_n! > 1 ? "s" : ""} sur {o.steps_n}</span>
        </>
      )}
      {o.due_on && (
        <span className="board-due">
          {red && <span className="pill pill-bad">En retard</span>}
          <span className={red ? "late" : "meta"}>Promise le {formatDay(o.due_on)}</span>
        </span>
      )}
      {col.next && <BoardMove id={o.id!} version={o.version!} next={col.next} due={o.due_on ?? ""} label={col.move!} />}
    </li>
  );
}

/** late orders across the whole workshop, not only the cards shown */
async function countLate(sb: Awaited<ReturnType<typeof supabaseServer>>, today: string) {
  const { count } = await sb.from("production_board").select("id", { count: "exact", head: true })
    .in("status", ["confirmed", "in_production", "on_hold"]).lt("due_on", today);
  return count ?? 0;
}

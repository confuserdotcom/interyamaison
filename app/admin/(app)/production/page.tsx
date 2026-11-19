import { Hammer } from "lucide-react";
import Link from "next/link";
import { formatDay, todayLocal } from "@/lib/admin/time";
import { requireTeam } from "@/lib/auth/session";
import { BOARD, isLate } from "@/lib/production/steps";
import { supabaseServer } from "@/lib/supabase/server";
import { SalesNav } from "../quotes/SalesNav";
import { BoardMove } from "./BoardMove";

export const metadata = { title: "Atelier" };

/** the workshop board: one column per stage, the oldest order first; red once past its promised date */
export default async function Production() {
  await requireTeam();
  const sb = await supabaseServer();
  const { data: rows, error } = await sb.from("production_board")
    .select("id, number, status, due_on, created_at, version, client_name, steps_n, done_n, items_n")
    .order("due_on", { ascending: true, nullsFirst: false }).order("created_at");
  const today = todayLocal();
  const all = rows ?? [];
  const late = all.filter((o) => isLate(o.due_on, today, o.status!)).length;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Atelier</h1>
          <p className="meta">
            {all.length ? `${all.length} commande${all.length > 1 ? "s" : ""} à l'atelier` : "Rien à l'atelier"}
            {late ? `, ${late} en retard` : ""}
          </p>
        </div>
      </header>
      <SalesNav here="production" />
      {error ? (
        <p className="alert alert-bad" role="alert">Le tableau n&apos;a pas pu être lu. Rechargez la page.</p>
      ) : all.length === 0 ? (
        <p className="card empty">
          <Hammer aria-hidden="true" strokeWidth={1.75} />
          <span>Aucune commande à fabriquer. Un devis accepté arrive ici, dans « À lancer ».</span>
        </p>
      ) : (
        <div className="board">
          {BOARD.map((col) => {
            const cards = all.filter((o) => o.status === col.status);
            if (col.status === "on_hold" && cards.length === 0) return null;
            return (
              <section key={col.status} className="board-col" aria-labelledby={`col-${col.status}`} data-col={col.status}>
                <h2 id={`col-${col.status}`}>{col.label}<span className="meta">{cards.length}</span></h2>
                {cards.length === 0 ? <p className="meta">Aucune.</p> : (
                  <ul className="board-cards">
                    {cards.map((o) => {
                      const red = isLate(o.due_on, today, o.status!);
                      return (
                        <li key={o.id} className={red ? "board-card is-late" : "board-card"} data-card={o.number} data-late={red ? "1" : undefined}>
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
                          {o.due_on && <span className={red ? "pill pill-bad" : "meta"}>{red ? "En retard, promise le " : "Promise le "}{formatDay(o.due_on)}</span>}
                          {col.next && <BoardMove id={o.id!} version={o.version!} next={col.next} due={o.due_on ?? ""} label={col.move!} />}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

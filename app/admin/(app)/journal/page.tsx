import { BookOpen, Plus } from "lucide-react";
import Link from "next/link";
import { STATUS_LABEL } from "@/lib/admin/journalForm";
import { requireCan } from "@/lib/auth/session";
import type { JournalStatus } from "@/lib/journal";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../../Alert";
import { ShopNav } from "../boutique/ShopNav";
import { setArticleStatus } from "./actions";

export const metadata = { title: "Journal" };

const PILL: Record<JournalStatus, string> = { hidden: "pill", draft: "pill pill-brass", reviewed: "pill pill-ok" };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default async function Journal({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireCan("catalogue.write");
  const { err } = await searchParams;
  const sb = await supabaseServer();
  const { data: rows, error } = await sb.from("journal_articles").select("id, slug, status, published_on, title_fr, title_en")
    .order("published_on", { ascending: false }).order("created_at", { ascending: false });
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Journal</h1>
          <p className="meta">Les articles conseils du site. Un article reste hors de Google tant que l&apos;atelier ne l&apos;a pas relu.</p>
        </div>
        <Link className="btn" href="/admin/journal/nouveau"><Plus aria-hidden="true" strokeWidth={1.75} /> Nouvel article</Link>
      </header>
      <ShopNav here="/admin/journal" />
      {err && <Alert kind="bad">« {err} » n&apos;a pas changé : il manque l&apos;anglais. Ouvrez l&apos;article pour le compléter.</Alert>}
      {error ? <Alert kind="bad">Liste indisponible : {error.message}</Alert> : !rows?.length ? (
        <section className="card"><p className="empty"><BookOpen aria-hidden="true" strokeWidth={1.75} /><span>Aucun article pour l&apos;instant.</span></p></section>
      ) : (
        <ul className="list" data-journal-list>
          {rows.map((r) => {
            const s = r.status as JournalStatus;
            const next: { to: JournalStatus; label: string }[] = s === "hidden" ? [{ to: "draft", label: "Mettre sur le site" }]
              : s === "draft" ? [{ to: "reviewed", label: "Marquer relu" }, { to: "hidden", label: "Cacher" }]
              : [{ to: "draft", label: "Retirer de Google" }, { to: "hidden", label: "Cacher" }];
            return (
              <li key={r.id} data-article={r.slug} data-status={s}>
                <div className="list-main">
                  <span className="who">
                    <strong><Link className="link" href={`/admin/journal/${r.slug}`}>{r.title_fr}</Link></strong>
                    <span className="meta">{day(r.published_on)}{r.title_en ? "" : " · anglais à écrire"}</span>
                  </span>
                  <span className="list-actions">
                    <span className={PILL[s]}>{STATUS_LABEL[s]}</span>
                    {next.map((n) => (
                      <form key={n.to} action={setArticleStatus}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="slug" value={r.slug} />
                        <input type="hidden" name="status" value={n.to} />
                        <button className={`btn btn-small ${n.to === "reviewed" ? "" : "btn-quiet"}`} data-to={n.to}>{n.label}</button>
                      </form>
                    ))}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

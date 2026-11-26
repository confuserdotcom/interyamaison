import { ChevronRight, Search, Star, Users } from "lucide-react";
import Link from "next/link";
import { formatPhone } from "@/lib/admin/phone";
import { requireTeam } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Clients" };

const PAGE = 40;

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireTeam();
  const sp = await searchParams;
  const page = Math.max(1, Math.min(100, Number(sp.page) || 1));
  const q = (sp.q ?? "").replace(/[,()*%\\:"]/g, " ").trim().slice(0, 60);
  const sb = await supabaseServer();
  let list = sb.from("clients").select("id, name, phone, email, city, kind, blocked, requests(count)")
    .order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE);
  if (q) {
    const digits = q.replace(/\D/g, "").replace(/^0+/, "");
    list = list.or([`name.ilike.*${q}*`, `email.ilike.*${q}*`, ...(digits.length >= 4 && /^[\d\s+.-]+$/.test(q) ? [`phone.ilike.*${digits}*`] : [])].join(","));
  }
  const { data, error } = await list;
  const rows = (data ?? []).slice(0, PAGE);
  const more = (data?.length ?? 0) > PAGE;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Clients</h1>
          <p className="meta">Une fiche par numéro de téléphone, créée par la première demande.</p>
        </div>
        <Link className="btn btn-quiet btn-small" href="/admin/reviews" data-reviews-link>
          <Star aria-hidden="true" strokeWidth={1.75} />Avis
        </Link>
      </header>
      <form className="filters" role="search" action="/admin/clients">
        <label className="search">
          <span className="sr-only">Chercher un client</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input type="search" name="q" defaultValue={q} placeholder="Nom, téléphone ou e-mail" autoComplete="off" enterKeyHint="search" />
        </label>
      </form>
      {error ? (
        <p className="alert alert-bad" role="alert">La liste n&apos;a pas pu être lue. Rechargez la page.</p>
      ) : rows.length === 0 ? (
        <p className="card empty">
          <Users aria-hidden="true" strokeWidth={1.75} />
          <span>{q ? `Aucun client pour « ${q} ».` : "Aucun client pour l'instant. Chaque demande du site crée ou complète une fiche."}</span>
        </p>
      ) : (
        <ul className="list inbox">
          {rows.map((c) => {
            const n = (c.requests as unknown as { count: number }[])[0]?.count ?? 0;
            return (
              <li key={c.id} data-client={c.phone ?? c.email}>
                <Link href={`/admin/clients/${c.id}`} className="inbox-row">
                  <span className="inbox-top">
                    <strong>{c.name}</strong>
                    <span className="meta">{n} demande{n > 1 ? "s" : ""}</span>
                  </span>
                  <span className="inbox-sub">
                    {c.kind === "pro" && <span className="pill pill-brass">Pro</span>}
                    {c.blocked && <span className="pill pill-bad">Bloqué</span>}
                    {c.phone && <span className="meta">{formatPhone(c.phone)}</span>}
                    {c.email && <span className="meta break">{c.email}</span>}
                    {c.city && <span className="meta">{c.city}</span>}
                  </span>
                  <ChevronRight className="chev" aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {(page > 1 || more) && (
        <nav className="pager" aria-label="Pages">
          {page > 1 && <Link className="btn btn-quiet btn-small" href={`/admin/clients?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page - 1) })}`}>Page précédente</Link>}
          {more && <Link className="btn btn-quiet btn-small" href={`/admin/clients?${new URLSearchParams({ ...(q ? { q } : {}), page: String(page + 1) })}`}>Page suivante</Link>}
        </nav>
      )}
    </>
  );
}

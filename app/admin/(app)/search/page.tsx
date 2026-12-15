import { adminT } from "@/lib/admin/lang-server";
import { Search } from "lucide-react";
import Link from "next/link";
import { groupHits } from "@/lib/admin/search/kinds";
import { searchAll } from "@/lib/admin/search/server";
import { requireCan } from "@/lib/auth/session";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Rechercher") };
}

/** search everything: the phone's "Rechercher", and the page the palette falls back to without JavaScript */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireCan("team");
  const q = String((await searchParams).q ?? "").slice(0, 100);
  const { hits, failed } = await searchAll(me.role, q, 50);
  const groups = groupHits(hits);
  return (
    <>
      <header className="page-head"><div><h1>Rechercher</h1></div></header>
      <form role="search" action="/admin/search">
        <label className="search">
          <span className="sr-only">Rechercher un client, une commande, un devis</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input name="q" type="search" defaultValue={q} placeholder="Nom, téléphone, C-2026-…" autoComplete="off" enterKeyHint="search" autoFocus />
        </label>
      </form>
      {failed ? (
        <p className="alert alert-bad" role="alert">La recherche n&apos;a pas répondu. Réessayez.</p>
      ) : q.trim().length < 2 ? (
        <p className="meta">Tapez au moins deux lettres ou chiffres : un nom, un téléphone, un numéro de commande, de devis ou de demande.</p>
      ) : groups.length === 0 ? (
        <p className="card empty"><span>Aucun résultat pour « {q} ».</span></p>
      ) : (
        groups.map((g) => (
          <section key={g.kind} className="section" aria-labelledby={`s-${g.kind}`}>
            <h2 id={`s-${g.kind}`} className="nav-group-label">{g.label}</h2>
            <ul className="card list menu-list" data-search-group={g.kind}>
              {g.hits.map((h) => (
                <li key={`${h.kind}-${h.id}`}>
                  <Link className="row-link search-hit" href={h.href}>
                    <span />
                    <span className="search-hit-text">
                      <strong>{h.title}</strong>
                      <span className="meta">{[h.ref, h.subtitle].filter(Boolean).join(", ")}</span>
                    </span>
                    <span />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

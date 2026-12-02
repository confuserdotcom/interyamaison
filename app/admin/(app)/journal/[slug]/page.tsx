import Link from "next/link";
import { notFound } from "next/navigation";
import type { ArticleValues } from "@/lib/admin/journalForm";
import { requireCan } from "@/lib/auth/session";
import type { JournalStatus } from "@/lib/journal";
import { supabaseServer } from "@/lib/supabase/server";
import { ArticleForm } from "./ArticleForm";

export const metadata = { title: "Article" };

export default async function ArticlePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string }> }) {
  await requireCan("catalogue.write");
  const { slug } = await params;
  const { ok } = await searchParams;
  let id: string | undefined, version: number | undefined;
  let initial: ArticleValues = {
    slug: "", status: "hidden", published_on: new Date().toISOString().slice(0, 10), room: "",
    title_fr: "", title_en: "", description_fr: "", description_en: "", body_fr: "", body_en: "",
  };
  if (slug !== "nouveau") {
    const sb = await supabaseServer();
    const { data } = await sb.from("journal_articles")
      .select("id, version, slug, status, published_on, room, title_fr, title_en, description_fr, description_en, body_fr, body_en")
      .eq("slug", slug).maybeSingle();
    if (!data) notFound();
    const { id: i, version: ver, room, status, ...rest } = data;
    id = i; version = ver;
    initial = { ...rest, room: room ?? "", status: status as JournalStatus };
  }
  return (
    <>
      <header className="page-head">
        <div>
          <p className="meta"><Link className="link" href="/admin/journal">Journal</Link></p>
          <h1>{id ? initial.title_fr : "Nouvel article"}</h1>
          {id && initial.status !== "hidden" && (
            <p className="meta"><a className="link" href={`/fr/journal/${slug}`} target="_blank" rel="noopener">Voir sur le site</a></p>
          )}
        </div>
      </header>
      <ArticleForm id={id} version={version} initial={initial} ok={ok === "1"} />
    </>
  );
}

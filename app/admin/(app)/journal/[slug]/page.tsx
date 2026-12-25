import { adminT } from "@/lib/admin/lang-server";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { PageHeader, linkLook } from "@/components/admin/ui";
import type { ArticleValues } from "@/lib/admin/journalForm";
import { requireCan } from "@/lib/auth/session";
import type { JournalStatus } from "@/lib/journal";
import { supabaseServer } from "@/lib/supabase/server";
import { ArticleForm } from "./ArticleForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Article") };
}

export default async function ArticlePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string }> }) {
  const t = await adminT();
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
    if (!data) return <AdminNotFound />;
    const { id: i, version: ver, room, status, ...rest } = data;
    id = i; version = ver;
    initial = { ...rest, room: room ?? "", status: status as JournalStatus };
  }
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Journal", href: "/admin/journal" }]}
        title={id ? initial.title_fr : t("Nouvel article")}
        subtitle={
          id && initial.status !== "hidden" ? (
            <a className={linkLook} href={`/fr/journal/${slug}`} target="_blank" rel="noopener">Voir sur le site</a>
          ) : undefined
        }
      />
      <ArticleForm id={id} version={version} initial={initial} ok={ok === "1"} />
    </>
  );
}

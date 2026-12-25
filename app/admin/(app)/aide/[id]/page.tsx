import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import AdminNotFound from "@/app/admin/(app)/not-found";
import { PageHeader } from "@/components/admin/ui";
import { linkLook, quietLook } from "@/components/admin/ui/looks";
import { ARTICLES, TOPICS } from "@/lib/admin/help/articles";
import { articlesFor } from "@/lib/admin/help/find";
import { adminT } from "@/lib/admin/lang-server";
import { cn } from "@/lib/admin/cn";
import { requireCan } from "@/lib/auth/session";
import { ArticleBody } from "../ArticleBody";

async function find(id: string) {
  const me = await requireCan("team");
  // an article for a role that cannot do it is not there for that role
  return articlesFor(me.role).find((a) => a.id === id) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const t = await adminT();
  const a = await find((await params).id);
  return { title: a ? a.title[t.lang] : t("Aide") };
}

/** one help article on its own page (CON-310): a link to share, or to keep open in a tab */
export default async function HelpArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await adminT();
  const lang = t.lang;
  const a = await find((await params).id);
  if (!a) return <AdminNotFound />;
  const me = await requireCan("team");
  const topic = TOPICS.find((x) => x.id === a.topic)!;
  const mine = new Set(articlesFor(me.role).map((x) => x.id));
  const more = ARTICLES.filter((x) => x.topic === a.topic && x.id !== a.id && mine.has(x.id));
  return (
    <>
      <Link href="/admin/aide" className={cn(quietLook, "gap-1.5 self-start")} data-help-back-page>
        <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.75} />{t("Aide")}
      </Link>
      <PageHeader title={a.title[lang]} subtitle={topic.title[lang]} lang={lang} />
      <div className="flex max-w-2xl flex-col gap-8">
        <ArticleBody a={a} lang={lang} words={{ open: t("Y aller"), tips: t("Bon à savoir"), step: t("étape") }} />
        {more.length > 0 && (
          <nav aria-labelledby="help-more" className="flex flex-col gap-2 border-t border-[var(--color-border)] pt-4" data-help-more>
            <h2 id="help-more" className="text-sm font-semibold text-[var(--color-text-secondary)]">{t("Dans le même thème")}</h2>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {more.map((x) => <li key={x.id}><Link className={cn(linkLook, "inline-flex min-h-11 items-center text-sm md:min-h-8")} href={`/admin/aide/${x.id}`}>{x.title[lang]}</Link></li>)}
            </ul>
          </nav>
        )}
      </div>
    </>
  );
}

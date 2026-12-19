import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { metaLook } from "@/components/admin/ui/looks";
import { ARTICLES, TOPICS } from "@/lib/admin/help/articles";
import { parseOnboarding } from "@/lib/admin/guide";
import { articlesFor } from "@/lib/admin/help/find";
import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { HelpTools } from "./HelpTools";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Aide") };
}

/** Every help article, by topic (CON-310): the *Aide* page of the account menu, and "Toutes les fiches" in the panel. */
export default async function HelpPage() {
  const t = await adminT();
  const me = await requireCan("team");
  const lang = t.lang;
  const mine = new Set(articlesFor(me.role).map((a) => a.id));
  const { data: prefRow } = await (await supabaseServer()).from("admin_prefs").select("*").eq("user_id", me.id).maybeSingle();
  const guideHidden = parseOnboarding((prefRow as { onboarding?: unknown } | null)?.onboarding).guideHidden;
  return (
    <>
      <PageHeader title={t("Aide")} subtitle={t("Des fiches courtes, étape par étape, avec un lien vers la page où chaque étape se fait.")} lang={lang} />
      <HelpTools guideHidden={guideHidden} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2" data-help-topics>
        {TOPICS.map((topic) => {
          const items = ARTICLES.filter((a) => a.topic === topic.id && mine.has(a.id));
          if (!items.length) return null;
          return (
            <section key={topic.id} aria-labelledby={`t-${topic.id}`} className="flex flex-col gap-2 rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-4" data-help-topic={topic.id}>
              <div>
                <h2 id={`t-${topic.id}`} className="text-base font-semibold">{topic.title[lang]}</h2>
                <p className={metaLook}>{topic.line[lang]}</p>
              </div>
              <ul className="m-0 flex list-none flex-col p-0">
                {items.map((a) => (
                  <li key={a.id} className="border-t border-[var(--color-border)] first:border-t-0">
                    <Link href={`/admin/aide/${a.id}`} className="flex min-h-12 items-center gap-3 py-2 hover:text-[var(--color-text-primary)]" data-help-link={a.id}>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-medium">{a.title[lang]}</span>
                        <span className={metaLook}>{a.summary[lang]}</span>
                      </span>
                      <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-[var(--color-text-secondary)]" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

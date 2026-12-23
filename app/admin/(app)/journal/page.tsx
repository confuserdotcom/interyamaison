import { LOCALE } from "@/lib/admin/i18n";
import type { AdminLang } from "@/lib/admin/lang";
import { adminT } from "@/lib/admin/lang-server";
import { BookOpen, Plus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@astryxdesign/core/Badge";
import { PageHeader, cardLook, linkLook, metaLook, primaryLook, quietLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { STATUS_LABEL } from "@/lib/admin/journalForm";
import { requireCan } from "@/lib/auth/session";
import type { JournalStatus } from "@/lib/journal";
import { supabaseServer } from "@/lib/supabase/server";
import { Alert } from "../../Alert";
import { setArticleStatus } from "./actions";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Journal") };
}

const TONE: Record<JournalStatus, "neutral" | "info" | "success"> = { hidden: "neutral", draft: "info", reviewed: "success" };
const day = (d: string, lang: AdminLang) => new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric" });

export default async function Journal({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const t = await adminT();
  await requireCan("catalogue.write");
  const { err } = await searchParams;
  const sb = await supabaseServer();
  const { data: rows, error } = await sb.from("journal_articles").select("id, slug, status, published_on, title_fr, title_en")
    .order("published_on", { ascending: false }).order("created_at", { ascending: false });
  if (error) console.error("[journal] list", error);
  return (
    <>
      <PageHeader
        title={t("Journal")}
        subtitle={t("Les articles conseils du site. Un article reste hors de Google tant que l'atelier ne l'a pas relu.")}
        primary={<Link className={primaryLook} href="/admin/journal/nouveau"><Plus aria-hidden="true" strokeWidth={1.75} size={16} /> {t("Nouvel article")}</Link>}
      />
      {err && <Alert kind="bad">{t("« {slug} » n'a pas changé : il manque l'anglais. Ouvrez l'article pour le compléter.", { slug: err })}</Alert>}
      {error ? <Alert kind="bad">{t("La liste n'a pas pu être lue. Rechargez la page.")}</Alert> : !rows?.length ? (
        <section className={`${cardLook} flex-row items-start gap-3 text-sm text-[var(--color-text-secondary)]`}>
          <BookOpen aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-5 shrink-0 text-[var(--color-icon-secondary)]" />
          <span>{t("Aucun article pour l'instant.")}</span>
        </section>
      ) : (
        <ul
          className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-0"
          data-journal-list
        >
          {rows.map((r) => {
            const s = r.status as JournalStatus;
            const next: { to: JournalStatus; label: string }[] = s === "hidden" ? [{ to: "draft", label: t("Mettre sur le site") }]
              : s === "draft" ? [{ to: "reviewed", label: t("Marquer relu") }, { to: "hidden", label: t("Cacher") }]
              : [{ to: "draft", label: t("Retirer de Google") }, { to: "hidden", label: t("Cacher") }];
            return (
              <li key={r.id} data-article={r.slug} data-status={s} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <strong className="font-semibold text-[var(--color-text-primary)]">
                    <Link className={cn(linkLook, "max-md:inline-flex max-md:min-h-11 max-md:items-center")} href={`/admin/journal/${r.slug}`}>{r.title_fr}</Link>
                  </strong>
                  <span className={metaLook}>{day(r.published_on, t.lang)}{r.title_en ? "" : t(" · anglais à écrire")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={TONE[s]} label={t(STATUS_LABEL[s])} />
                  {next.map((n) => (
                    <form key={n.to} action={setArticleStatus}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="slug" value={r.slug} />
                      <input type="hidden" name="status" value={n.to} />
                      <button className={n.to === "reviewed" ? primaryLook : quietLook} data-to={n.to}>{n.label}</button>
                    </form>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

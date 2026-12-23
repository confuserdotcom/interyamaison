"use client";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { ArrowLeft, Compass, Keyboard, Search, SquareArrowOutUpRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/app/admin/Providers";
import { openKeys } from "@/components/admin/ui";
import { fieldLook, linkLook, metaLook, quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import { ARTICLES, type HelpArticle, TOPICS } from "@/lib/admin/help/articles";
import { articleById, articlesFor, forPage, searchHelp } from "@/lib/admin/help/find";
import type { Role } from "@/lib/auth/access";
import { ArticleBody } from "./ArticleBody";
import { openTour } from "./Help";

/**
 * The help panel (CON-310): a side panel that leaves the page usable, so a person reads a step and
 * does it on the real page, as in Intercom or Stripe. It opens on the articles for the page they
 * are on, searches every article, and shows one article at a time. On a phone it covers the screen
 * and closes when a step's link is followed.
 */
export default function HelpPanel({ open, at, role, onClose }: { open: boolean; at: { id: string | null }; role: Role; onClose: () => void }) {
  const t = useT();
  const lang = t.lang;
  const path = usePathname();
  const phone = useMediaQuery("(max-width: 639px)", false);
  const [id, setId] = useState<string | null>(at.id);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);

  // opened on an article (from Ctrl K): show it; opened plainly: the list for this page
  const [asked, setAsked] = useState(at);
  if (asked !== at) { setAsked(at); setId(at.id); setQ(""); }

  const article = useMemo(() => (id ? articleById(id, role) : undefined), [id, role]);
  const here = useMemo(() => forPage(path, role), [path, role]);
  const found = useMemo(() => searchHelp(q, lang, role), [q, lang, role]);
  const mine = useMemo(() => new Set(articlesFor(role).map((a) => a.id)), [role]);

  // the reader starts at the top of each article, with the focus on its back button
  useEffect(() => {
    if (!open) return;
    box.current?.scrollIntoView({ block: "start" });
    if (article) box.current?.querySelector<HTMLElement>("[data-help-back]")?.focus({ preventScroll: true });
  }, [article, open]);

  const words = { open: t("Y aller"), tips: t("Bon à savoir"), step: t("étape") };
  const row = (a: HelpArticle) => (
    <li key={a.id}>
      <button
        type="button" onClick={() => setId(a.id)}
        className="flex min-h-12 w-full flex-col items-start gap-0.5 rounded-[var(--radius-element)] px-2 py-2 text-start hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)]"
        data-help-open={a.id}
      >
        <span className="text-sm font-medium">{a.title[lang]}</span>
        <span className={cn(metaLook, "line-clamp-2")}>{a.summary[lang]}</span>
      </button>
    </li>
  );

  const list = (
    <div className="flex flex-col gap-5" data-help-home>
      <label className="relative block">
        <span className="sr-only">{t("Chercher dans l'aide")}</span>
        <Search aria-hidden="true" size={16} strokeWidth={1.75} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]" />
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Une question ? Ex. : facture, livraison, promo")}
          className={cn(fieldLook, "ps-9")} autoComplete="off" enterKeyHint="search" data-autofocus data-help-search
        />
      </label>

      {q.trim() ? (
        <section aria-label={t("Résultats")} aria-live="polite">
          {found.length ? (
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0" data-help-results>{found.map(row)}</ul>
          ) : (
            <p className={metaLook} data-help-none>{t("Rien trouvé pour « {q} ». Essayez un autre mot, ou parcourez les fiches ci-dessous.", { q: q.trim() })}</p>
          )}
        </section>
      ) : here.length > 0 && (
        <section aria-labelledby="help-here" data-help-here>
          <h3 id="help-here" className="pb-1 text-[0.8125rem] font-semibold text-[var(--color-text-secondary)]">{t("Sur cette page")}</h3>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{here.map(row)}</ul>
        </section>
      )}

      {!q.trim() && TOPICS.map((topic) => {
        const items = ARTICLES.filter((a) => a.topic === topic.id && mine.has(a.id) && !here.includes(a));
        if (!items.length) return null;
        return (
          <section key={topic.id} aria-labelledby={`help-t-${topic.id}`}>
            <h3 id={`help-t-${topic.id}`} className="pb-1 text-[0.8125rem] font-semibold text-[var(--color-text-secondary)]">{topic.title[lang]}</h3>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{items.map(row)}</ul>
          </section>
        );
      })}

      <div className="flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-4">
        <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openTour()} data-help-tour>
          <Compass aria-hidden="true" size={16} strokeWidth={1.75} />{t("Visite guidée")}
        </button>
        <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => { onClose(); openKeys(); }} data-help-keys>
          <Keyboard aria-hidden="true" size={16} strokeWidth={1.75} />{t("Raccourcis clavier")}
        </button>
        <Link className={cn(quietLook, "gap-1.5")} href="/admin/aide" onClick={onClose} data-help-all>
          <SquareArrowOutUpRight aria-hidden="true" size={16} strokeWidth={1.75} />{t("Toutes les fiches")}
        </Link>
      </div>
    </div>
  );

  return (
    <Drawer
      isOpen={open} onOpenChange={(o) => { if (!o) onClose(); }} label={t("Aide")}
      // beside the page on a desk, so a step is done while it is read; the whole screen on a phone
      hasScrim={phone} width={420} experimental={{ isFullWidthOnMobile: true }}
      data-help-panel
    >
      <div ref={box} className="flex min-w-0 flex-col gap-4">
        <DrawerHeader
          title={article ? article.title[lang] : t("Aide")}
          onOpenChange={(o) => { if (!o) onClose(); }}
          startContent={article ? (
            <button type="button" className={cn(quietLook, "min-w-11 px-0 md:min-w-9")} aria-label={t("Retour à l'aide")} onClick={() => setId(null)} data-help-back>
              <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.75} />
            </button>
          ) : undefined}
        />
        {article && mine.has(article.id) ? (
          <>
            <ArticleBody a={article} lang={lang} words={words} compact go={phone ? onClose : undefined} />
            <Link className={cn(linkLook, "inline-flex min-h-11 items-center self-start text-sm md:min-h-8")} href={`/admin/aide/${article.id}`} onClick={onClose} data-help-page>{t("Ouvrir en pleine page")}</Link>
          </>
        ) : list}
      </div>
    </Drawer>
  );
}

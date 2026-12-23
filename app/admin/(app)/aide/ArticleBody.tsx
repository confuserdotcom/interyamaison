import { ArrowRight, Lightbulb } from "lucide-react";
import Link from "next/link";
import type { AdminLang } from "@/lib/admin/lang";
import type { HelpArticle, HelpStep } from "@/lib/admin/help/articles";
import { said } from "@/lib/admin/help/find";
import { linkLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";

/**
 * One help article (CON-310): what it is for, its numbered steps, each with a link to the page where
 * it is done, then its titled lists if it has some, then "Bon à savoir". The same in the help panel and on its own page. No hooks, so a
 * server page and the client panel both draw it; `go` lets the panel close itself on a phone.
 */
export function ArticleBody({ a, lang, words, go, compact = false }: {
  a: HelpArticle; lang: AdminLang;
  words: { open: string; tips: string; step: string };
  go?: () => void;
  compact?: boolean;
}) {
  // under the page's h1, or under the panel's own h2
  const H = compact ? "h3" : "h2";
  const goTo = (s: HelpStep, from: string) => s.href && (
    <Link
      href={s.href} onClick={go}
      className={cn(linkLook, "inline-flex min-h-11 items-center gap-1 text-sm md:min-h-8")}
      data-help-go
    >
      {words.open}<ArrowRight aria-hidden="true" size={14} strokeWidth={2} />
      <span className="sr-only">, {from}</span>
    </Link>
  );
  return (
    <div className="flex min-w-0 flex-col gap-5" data-help-article={a.id}>
      <p className={cn("text-[var(--color-text-secondary)]", compact ? "text-sm" : "text-base")}>{said(a.summary[lang], lang)}</p>
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {a.steps.map((s, i) => (
          <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3" data-help-step>
            <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-[var(--color-background-muted)] text-sm font-semibold tabular-nums">{i + 1}</span>
            <div className="flex min-w-0 flex-col items-start gap-1.5 pt-0.5">
              <p className="text-sm leading-relaxed [overflow-wrap:anywhere]">{said(s[lang], lang)}</p>
              {goTo(s, `${words.step} ${i + 1}`)}
            </div>
          </li>
        ))}
      </ol>
      {a.sections?.map((x) => (
        <section key={x.id} aria-labelledby={`help-${a.id}-${x.id}`} className="flex flex-col gap-2" data-help-section={x.id}>
          <H id={`help-${a.id}-${x.id}`} className="text-base font-semibold">{x.title[lang]}</H>
          <ul className="m-0 flex list-disc flex-col gap-1.5 ps-5">
            {x.lines.map((l, i) => (
              <li key={i} className="text-sm leading-relaxed [overflow-wrap:anywhere]">{said(l[lang], lang)}{l.href && <div>{goTo(l, x.title[lang])}</div>}</li>
            ))}
          </ul>
        </section>
      ))}
      {a.tips?.length ? (
        <aside className="flex flex-col gap-2 rounded-[var(--radius-container)] bg-[var(--color-background-muted)] p-3 sm:p-4" aria-label={words.tips}>
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Lightbulb aria-hidden="true" size={16} strokeWidth={1.75} />{words.tips}</p>
          <ul className="m-0 flex list-disc flex-col gap-1.5 ps-5">
            {a.tips.map((x, i) => <li key={i} className="text-sm leading-relaxed">{said(x[lang], lang)}</li>)}
          </ul>
        </aside>
      ) : null}
    </div>
  );
}

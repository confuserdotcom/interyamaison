"use client";
import type { ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { ICONS } from "@/app/admin/(app)/icons";
import { openHelp } from "@/app/admin/(app)/aide/Help";
import { useKitLang } from "@/lib/admin/lang-context";
import type { Icon } from "@/lib/admin/nav";
import { quietLook } from "./looks";
import { kitText, type KitLang } from "./strings";

/**
 * A main list page with nothing in it yet (CON-314): what the page is for, the first thing to do,
 * and the help article for it. Shown only when there is nothing at all, never when a filter or a
 * search finds nothing (ViewEmpty says that). The page passes `action` only to a role that may do
 * the first thing, so the others read the sentence without a button they could not use.
 *
 * `icon` is the page's icon name from lib/admin/nav.ts, not a component, so a server page can pass it.
 * "Comment faire" is a real link to /admin/aide/<id>: it opens the help panel beside the page, and
 * still works as a link in a new tab or with no script.
 */
export function FirstRun({ icon, title, line, action, help, lang: forced }: {
  icon: Icon;
  /** short: what is not there yet ("Pas encore de devis.") */
  title: string;
  /** one sentence: what the page is for and how things arrive in it */
  line: string;
  /** the first thing to do, built with primaryLook; leave it out for a role that cannot do it */
  action?: ReactNode;
  /** the article id in lib/admin/help/articles.ts */
  help: string;
  lang?: KitLang;
}) {
  const t = kitText(useKitLang(forced));
  const I = ICONS[icon];
  return (
    // the page's icon on a raised tile, two faint rings around it like ripples, a soft wash behind:
    // quiet, and clearly the start of something rather than an error (shared.css, .first-run)
    <section className="first-run mx-auto flex max-w-md flex-col items-center px-4 py-14 text-center sm:py-20" data-first-run={help} aria-labelledby={`first-${help}`}>
      <div aria-hidden="true" className="relative mb-7 flex size-40 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-[var(--color-border)] opacity-40" />
        <span className="absolute inset-[22px] rounded-full border border-[var(--color-border)] opacity-80" />
        <span className="absolute inset-11 rounded-full bg-[var(--color-background-muted)] blur-2xl" />
        <span className="relative flex size-16 items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-background-card)] text-[var(--color-text-primary)] shadow-[var(--shadow-med)]">
          <I size={28} strokeWidth={1.5} />
        </span>
      </div>
      <h2 id={`first-${help}`} className="text-lg font-semibold tracking-tight text-balance">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--color-text-secondary)] text-pretty">{line}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2 max-sm:w-full max-sm:flex-col max-sm:[&>*]:w-full">
        {action}
        <a
          className={quietLook}
          href={`/admin/aide/${help}`}
          data-first-help={help}
          onClick={(e) => {
            // a plain click opens the panel beside the page; Ctrl, ⌘ or middle click keep the link
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            openHelp(help);
          }}
        >
          <CircleHelp aria-hidden="true" size={16} strokeWidth={1.75} />{t.howTo}
        </a>
      </div>
    </section>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/admin/cn";

export type SubNavItem = {
  href: string;
  label: ReactNode;
  /** a number after the label: what waits in that tab */
  count?: number | null;
  /** extra attributes the browser tests find a tab by, e.g. `{ "data-stage": "open" }` */
  data?: Record<`data-${string}`, string>;
};

/**
 * The pages inside one place (Réglages, Site et boutique) or the states of one list (Devis,
 * Commandes): a row of link tabs, the current one raised. Links, not buttons, so each tab has its
 * own address and works before JavaScript loads. On a phone the row scrolls sideways rather than
 * wrapping, so a long row never pushes the page down; each tab is 44 px tall there.
 *
 * `subnav` stays on the list as the name the browser tests find it by; it carries no style.
 */
export function SubNav({ label, items, here, className }: { label: string; items: SubNavItem[]; here: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("min-w-0 max-w-full pb-4 sm:pb-6", className)}>
      <ul className="subnav m-0 flex w-fit max-w-full list-none gap-1 overflow-x-auto rounded-[var(--radius-container)] bg-[var(--color-background-muted)] p-1 [scrollbar-width:none]">
        {items.map((i) => {
          const on = i.href === here;
          return (
            <li key={i.href} className="shrink-0">
              <Link
                href={i.href}
                aria-current={on ? "page" : undefined}
                {...i.data}
                className={cn(
                  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--radius-element)] px-3.5 text-sm font-medium whitespace-nowrap no-underline transition-colors md:min-h-9",
                  "focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)]",
                  on
                    ? "bg-[var(--color-background-card)] font-semibold text-[var(--color-text-primary)] shadow-sm"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]",
                )}
              >
                {i.label}
                {i.count ? (
                  <span
                    className={cn(
                      "inline-grid min-w-5 place-items-center rounded-full px-1.5 text-xs leading-5 font-semibold tabular-nums",
                      on ? "bg-[var(--color-background-inverted)] text-[var(--color-on-dark)]" : "bg-[var(--color-overlay-hover)] text-[var(--color-text-primary)]",
                    )}
                  >
                    {i.count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

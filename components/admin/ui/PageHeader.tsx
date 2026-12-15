"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import type { ReactNode } from "react";
import { BreadcrumbItem, Breadcrumbs } from "@astryxdesign/core/Breadcrumbs";
import { Heading } from "@astryxdesign/core/Heading";
import { kitText, type AdminLang } from "@/lib/admin/ui/strings";

export type Crumb = { label: string; href?: string };

/**
 * The top of every admin page: where you are, what this is, and the ONE thing to do next
 * (principle 1). Secondary actions go in `more` (an ActionMenu), never beside the primary.
 *
 *   <PageHeader crumbs={[{label: "Commandes", href: "/admin/orders"}]} title="C-2026-0680"
 *     status={<Badge … />} primary={<Button variant="primary" label="Planifier la livraison" … />}
 *     more={<ActionMenu items={…} />} />
 */
export function PageHeader({
  title,
  crumbs,
  subtitle,
  status,
  primary,
  more,
  stickyOnPhone = false,
  lang: forcedLang,
}: {
  title: string;
  crumbs?: Crumb[];
  subtitle?: ReactNode;
  /** a Badge or StatusDot next to the title */
  status?: ReactNode;
  /** a single primary Button */
  primary?: ReactNode;
  /** an ActionMenu with everything else */
  more?: ReactNode;
  /** the page repeats `primary` in a StickyAction: hide it here on a phone so it shows once */
  stickyOnPhone?: boolean;
  lang?: AdminLang;
}) {
  const lang = useKitLang(forcedLang);
  const t = kitText(lang);
  return (
    // On a phone the breadcrumb links grow to 44 px tall (house touch-target rule).
    <header
      className="flex flex-col gap-2 pb-4 sm:pb-6 max-sm:[&_nav_a]:inline-flex max-sm:[&_nav_a]:min-h-11 max-sm:[&_nav_a]:items-center"
      data-page-header
    >
      {crumbs && crumbs.length > 0 && (
        <Breadcrumbs label={t.breadcrumb} variant="supporting">
          {crumbs.map((c) => (
            <BreadcrumbItem key={c.label} href={c.href}>
              {c.label}
            </BreadcrumbItem>
          ))}
          <BreadcrumbItem isCurrent>{title}</BreadcrumbItem>
        </Breadcrumbs>
      )}
      {/* With the primary at the bottom of a phone screen only "…" is left here: keep it on the
          title's line rather than alone on a row of its own. */}
      <div className={`flex flex-wrap items-start justify-between gap-3${stickyOnPhone ? " max-sm:flex-nowrap" : ""}`}>
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Heading level={1}>{title}</Heading>
            {status}
          </div>
          {subtitle && <div className="text-sm text-[var(--color-text-secondary)]">{subtitle}</div>}
        </div>
        {(primary || more) && (
          // With stickyOnPhone the primary sits at the bottom of a phone screen (StickyAction)
          // and only shows here from `sm` up, next to the title.
          <div className="flex items-center gap-2">
            {primary && <div className={stickyOnPhone ? "max-sm:hidden" : undefined}>{primary}</div>}
            {more}
          </div>
        )}
      </div>
    </header>
  );
}

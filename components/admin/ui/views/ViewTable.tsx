"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { type RowSelect, SelectBox, selectAllLabel } from "../selection";
import { viewText, type ViewLang } from "./strings";
import type { ViewNav } from "./types";
import { useViewNav } from "./useViewNav";

export type ViewColumn<T> = {
  key: string;
  label: string;
  cell: (row: T) => ReactNode;
  /** a `defineView` sort key: the header becomes a button that sorts by it */
  sort?: string;
  /** right-aligned, tabular figures (amounts, counts) */
  numeric?: boolean;
  /** left out below 768 px, so a phone shows the few columns that matter */
  hideOnPhone?: boolean;
};

/**
 * The list layout: a table with a sticky header and sortable columns (the address holds the sort,
 * so the server sorts). The first column holds the row's link (`a.dt-main`): j / k move between
 * rows and Enter opens one, through the page's <TableKeys />. With `select` (useSelection), a first
 * column of tick boxes lets people act on several rows at once (CON-92); x ticks the focused row.
 */
export function ViewTable<T>({
  nav,
  caption,
  columns,
  rows,
  rowKey,
  href,
  lang = "fr",
  select,
}: {
  nav: ViewNav;
  /** read by screen readers only, e.g. "Clients" */
  caption: string;
  columns: readonly ViewColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  href: (row: T) => string;
  lang?: ViewLang;
  select?: RowSelect;
}) {
  const t = viewText(lang);
  const { go } = useViewNav(nav.spec, nav.query, nav.path, nav.page);
  const { sort } = nav.query;

  return (
    <div className="overflow-x-auto rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)]" data-list data-view-table>
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          {caption}, {t.count(rows.length)}
        </caption>
        <thead>
          <tr>
            {select && (
              <th scope="col" className={cn("sticky top-0 z-10 bg-[var(--color-background-card)]", "w-11 border-b border-[var(--color-border)] py-0 pr-0 pl-3 align-middle")}>
                <SelectBox checked={select.all} onToggle={select.toggleAll} label={selectAllLabel(lang)} />
              </th>
            )}
            {columns.map((c) => {
              const on = c.sort !== undefined && sort.key === c.sort;
              const Icon = on ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                  className={cn(
                    "sticky top-0 z-10 border-b border-[var(--color-border)] bg-[var(--color-background-card)] px-3 py-0 text-left text-xs font-medium whitespace-nowrap text-[var(--color-text-secondary)]",
                    c.numeric && "text-right",
                    c.hideOnPhone && "hidden md:table-cell",
                  )}
                >
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => go({ sort: { key: c.sort!, dir: on && sort.dir === "asc" ? "desc" : "asc" } })}
                      className={cn(
                        "-mx-1 inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-element)] px-1 hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] md:min-h-9",
                        on && "text-[var(--color-text-primary)]",
                      )}
                      data-sort-key={c.sort}
                    >
                      {c.label}
                      <Icon aria-hidden="true" size={14} strokeWidth={2} className={on ? "" : "opacity-40"} />
                    </button>
                  ) : (
                    <span className="inline-flex min-h-11 items-center md:min-h-9">{c.label}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className="group relative hover:bg-[var(--color-overlay-hover)] has-[a.dt-main:focus-visible]:bg-[var(--color-overlay-hover)] has-[input:checked]:bg-[var(--color-overlay-hover)]"
              data-view-row={rowKey(row)}
            >
              {select && (
                <td className={cn("w-11 border-b border-[var(--color-border)] py-0 pr-0 pl-3 align-middle", "group-last:border-b-0")}>
                  <SelectBox checked={select.on(rowKey(row))} onToggle={(range) => select.toggle(rowKey(row), range)} label={select.label(rowKey(row))} />
                </td>
              )}
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className={cn(
                    "border-b border-[var(--color-border)] px-3 py-2.5 align-middle group-last:border-b-0",
                    c.numeric && "text-right tabular-nums",
                    c.hideOnPhone && "hidden md:table-cell",
                  )}
                >
                  {i === 0 ? (
                    // the whole row is the link's target area (the ::after), the text stays one tab stop
                    <Link
                      href={href(row)}
                      className="dt-main font-medium text-[var(--color-text-primary)] outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                    >
                      {c.cell(row)}
                    </Link>
                  ) : (
                    c.cell(row)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

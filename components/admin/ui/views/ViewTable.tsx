"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { type RowSelect, SelectBox, selectAllLabel } from "../selection";
import { viewText, type ViewLang } from "./strings";
import { recordNumber } from "@/lib/admin/split";
import { useNarrowList, useSplit } from "../SplitView";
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

/** a run of rows under one heading, when the list is grouped (CON-133): "En cours · 12 · 8 400 MAD" */
export type ViewSection<T> = { key: string; title: ReactNode; meta?: ReactNode; rows: readonly T[] };

/** rows a long section shows before "Voir n de plus", so a big group never floods the page */
const SECTION_ROWS = 50;

/**
 * A row's first cell. With a page to open, the whole row is the link's target area (the ::after) and
 * the text stays one tab stop; without one it is plain text in the same weight.
 */
function FirstCell({ href, current, children }: { href: string | null; current: boolean; children: ReactNode }) {
  if (href === null) return <div className="font-medium text-[var(--color-text-primary)]">{children}</div>;
  return (
    <Link
      href={href}
      aria-current={current || undefined}
      className="dt-main font-medium text-[var(--color-text-primary)] outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
    >
      {children}
    </Link>
  );
}

/**
 * The list layout: a table with a sticky header and sortable columns (the address holds the sort,
 * so the server sorts). The first column holds the row's link (`a.dt-main`): j / k move between
 * rows and Enter opens one, through the page's <TableKeys />. With `select` (useSelection), a first
 * column of tick boxes lets people act on several rows at once (CON-92); x ticks the focused row.
 * `selectable` limits the boxes to the rows an action applies to. With `sections`, the rows come
 * under one heading per group (a `tbody` each, its heading a row header for screen readers).
 * A row with no page of its own (`href` gives null: a supplier, a shop message) is a plain row:
 * nothing to open, so j / k pass over it and its buttons stay what they are.
 */
export function ViewTable<T>({
  nav,
  caption,
  columns,
  rows,
  rowKey,
  href,
  lang: forcedLang,
  select,
  selectable,
  sections,
  keep,
}: {
  nav: ViewNav;
  /** read by screen readers only, e.g. "Clients" */
  caption: string;
  columns: readonly ViewColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** the page a row opens; null for a row that has none */
  href: (row: T) => string | null;
  lang?: ViewLang;
  select?: RowSelect;
  /** `rowKey` of a row that always shows, even past the first rows of a long section: the one just changed */
  keep?: string;
  /** which rows get a box; every row when left out */
  selectable?: (row: T) => boolean;
  /** the rows cut into groups; `rows` still holds them all (the caption counts them) */
  sections?: readonly ViewSection<T>[];
}) {
  const lang = useKitLang(forcedLang);
  const t = viewText(lang);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  // columns the person hid (Affichage, CON-176); the first one, the row's link, always shows
  const cols = columns.filter((c, i) => i === 0 || !nav.query.hide?.includes(c.key));
  const width = cols.length + (select ? 1 : 0);
  const { go } = useViewNav(nav.spec, nav.query, nav.path, nav.page);
  const { sort } = nav.query;
  // beside an open record the table shows what a phone shows
  const narrow = useNarrowList();
  const open = useSplit()?.current ?? null;
  const isOpen = (h: string | null) => open !== null && recordNumber(h, /./) === open;
  const away = (c: ViewColumn<T>) => c.hideOnPhone && (narrow ? "hidden" : "hidden md:table-cell");

  return (
    <div className="overflow-x-auto rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]" data-list data-view-table>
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
            {cols.map((c) => {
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
                    away(c),
                  )}
                >
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => go({ sort: { key: c.sort!, dir: on && sort.dir === "asc" ? "desc" : "asc" } })}
                      className={cn(
                        "-mx-1 inline-flex min-h-11 min-w-11 items-center gap-1 rounded-[var(--radius-element)] px-1 hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9",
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
        {(sections ?? [{ key: "", title: null, rows }]).map((sec) => {
          const all = opened.has(sec.key) || sec.rows.length <= SECTION_ROWS + 10;
          const kept = all || !keep ? undefined : sec.rows.slice(SECTION_ROWS).find((r) => rowKey(r) === keep);
          const shown = all ? sec.rows : [...sec.rows.slice(0, SECTION_ROWS), ...(kept ? [kept] : [])];
          return (
            <tbody key={sec.key} data-view-section={sections ? sec.key : undefined}>
              {sections && (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={width}
                    className="border-b border-[var(--color-border)] bg-[var(--color-background-muted)] px-3 py-2 text-left text-sm font-medium text-[var(--color-text-primary)]"
                  >
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      {sec.title}
                      {sec.meta && <span className="text-xs font-normal tabular-nums text-[var(--color-text-secondary)]">{sec.meta}</span>}
                    </span>
                  </th>
                </tr>
              )}
              {shown.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="group relative hover:bg-[var(--color-overlay-hover)] has-[a.dt-main:focus-visible]:bg-[var(--color-overlay-hover)] has-[input:checked]:bg-[var(--color-overlay-hover)] has-[a.dt-main[aria-current]]:bg-[var(--color-background-muted)] has-[a.dt-main[aria-current]]:shadow-[inset_3px_0_0_var(--color-accent)]"
                  data-view-row={rowKey(row)}
                >
                  {select && (
                    <td className={cn("w-11 border-b border-[var(--color-border)] py-0 pr-0 pl-3 align-middle", "group-last:border-b-0")}>
                      {(!selectable || selectable(row)) && (
                        <SelectBox checked={select.on(rowKey(row))} onToggle={(range) => select.toggle(rowKey(row), range)} label={select.label(rowKey(row))} />
                      )}
                    </td>
                  )}
                  {cols.map((c, i) => (
                    <td
                      key={c.key}
                      className={cn(
                        "border-b border-[var(--color-border)] px-3 py-2.5 align-middle group-last:border-b-0",
                        c.numeric && "text-right tabular-nums",
                        away(c),
                      )}
                    >
                      {i === 0 ? <FirstCell href={href(row)} current={isOpen(href(row))}>{c.cell(row)}</FirstCell> : c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
              {!all && (
                <tr>
                  <td colSpan={width} className="border-b border-[var(--color-border)] px-3 py-1">
                    <button
                      type="button"
                      onClick={() => setOpened((s) => new Set(s).add(sec.key))}
                      className="inline-flex min-h-11 items-center rounded-[var(--radius-element)] px-1 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9"
                      data-view-more={sec.key}
                    >
                      {t.showMore(sec.rows.length - shown.length)}
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
